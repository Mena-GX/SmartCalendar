import json
import logging
from logging.handlers import RotatingFileHandler
import os
import sys
import time
import uuid
from typing import Any, Dict, Optional
from flask import Flask, Response, g, has_request_context, request
from werkzeug.exceptions import HTTPException

SENSITIVE_KEYS = {
    "password",
    "token",
    "access_token",
    "refresh_token",
    "secret",
    "authorization",
    "api_key",
    "apikey",
    "cookie",
    "session",
}

# Variable to toggle console (stdout) output on or off.
# Can also be toggled via the LOG_TO_CONSOLE environment variable (e.g. LOG_TO_CONSOLE=false).
ENABLE_CONSOLE_LOGGING: bool = os.getenv("LOG_TO_CONSOLE", "true").lower() in (
    "1",
    "true",
    "yes",
    "on",
)



def sanitize_data(data: Any) -> Any:
    """Recursively redacts sensitive keys (passwords, tokens, secrets) in payloads."""
    if isinstance(data, dict):
        return {
            k: "[REDACTED]" if k.lower() in SENSITIVE_KEYS else sanitize_data(v)
            for k, v in data.items()
        }
    if isinstance(data, list):
        return [sanitize_data(item) for item in data]
    return data


class StructuredJsonFormatter(logging.Formatter):
    """
    Formats log records as single-line JSON objects containing timestamps,
    log levels, logger names, request context, and exception tracebacks.
    """

    def format(self, record: logging.LogRecord) -> str:
        entry: Dict[str, Any] = {
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(record.created)),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }

        # Automatically attach Flask request context if available
        if has_request_context():
            entry["request_id"] = getattr(g, "request_id", None)
            user = getattr(g, "current_user", None)
            entry["user_id"] = getattr(user, "id", None) if user else None
            entry["method"] = request.method
            entry["path"] = request.path

        # Attach explicit error action or error type if passed
        if hasattr(record, "action") and getattr(record, "action"):
            entry["action"] = getattr(record, "action")
        if hasattr(record, "error_type") and getattr(record, "error_type"):
            entry["error_type"] = getattr(record, "error_type")

        # Merge any additional structured payload attached via extra={"extra_data": {...}}
        if hasattr(record, "extra_data") and isinstance(getattr(record, "extra_data"), dict):
            entry.update(getattr(record, "extra_data"))

        # Format exception traceback if present
        if record.exc_info:
            entry["exception"] = self.formatException(record.exc_info)

        return json.dumps(entry, default=str)


def get_logger(name: str = "smart_calendar") -> logging.Logger:
    """Retrieves or creates a named logger under the smart_calendar namespace."""
    return logging.getLogger(name)


def setup_logging(
    app: Flask,
    log_dir: Optional[str] = None,
    log_level: int = logging.INFO,
    log_to_console: Optional[bool] = None,
) -> logging.Logger:
    """
    Initializes structured JSON logging for the Flask application.
    Configures:
    1. RotatingFileHandler writing to logs/backend.log (10MB max, 5 backups).
    2. StreamHandler outputting to stdout for container/cloud logging (optional).
    3. before_request and after_request lifecycle hooks for telemetry.
    4. Unhandled exception catcher.

    :param log_to_console: Set to True to print logs to the terminal/stdout, or False
                           to silence console output. If None, defaults to ENABLE_CONSOLE_LOGGING
                           (controllable via the LOG_TO_CONSOLE environment variable).
    """
    if log_to_console is None:
        log_to_console = ENABLE_CONSOLE_LOGGING

    if log_dir is None:
        log_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "logs")
    os.makedirs(log_dir, exist_ok=True)

    log_file_path = os.path.join(log_dir, "backend.log")

    formatter = StructuredJsonFormatter()

    # 1. Rotating File Handler (10 MB per file, keeps 5 rotation backups)
    file_handler = RotatingFileHandler(
        log_file_path,
        maxBytes=10 * 1024 * 1024,
        backupCount=5,
        encoding="utf-8",
    )
    file_handler.setFormatter(formatter)
    file_handler.setLevel(log_level)

    # 2. Console Stream Handler (stdout for terminal/Docker/CloudWatch)
    stream_handler = None
    if log_to_console:
        stream_handler = logging.StreamHandler(sys.stdout)
        stream_handler.setFormatter(formatter)
        stream_handler.setLevel(log_level)

    # 3. Configure root/smart_calendar logger
    root_app_logger = logging.getLogger("smart_calendar")
    root_app_logger.setLevel(log_level)

    # Clear any previous handlers to prevent duplicate output in reload mode
    root_app_logger.handlers.clear()
    root_app_logger.addHandler(file_handler)
    if stream_handler is not None:
        root_app_logger.addHandler(stream_handler)
    root_app_logger.propagate = False

    # Also attach the file handler to Flask's app.logger
    app.logger.setLevel(log_level)
    if not any(isinstance(h, RotatingFileHandler) for h in app.logger.handlers):
        app.logger.addHandler(file_handler)

    # 4. Request Lifecycle: before_request
    @app.before_request
    def record_request_start():
        g.start_time = time.time()
        # Accept client-supplied request ID or generate a new UUID
        g.request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())

        client_ip = (
            request.headers.get("CF-Connecting-IP")
            or (request.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
            or request.remote_addr
        )

        start_data: Dict[str, Any] = {
            "event": "request_started",
            "method": request.method,
            "path": request.path,
            "ip": client_ip,
        }

        query_args = dict(request.args)
        if query_args:
            start_data["query"] = sanitize_data(query_args)

        if request.method in ("POST", "PUT", "PATCH") and request.is_json:
            payload = request.get_json(silent=True)
            if payload is not None:
                start_data["body"] = sanitize_data(payload)

        root_app_logger.info(
            f"--> {request.method} {request.path}",
            extra={"extra_data": start_data},
        )

    # 5. Request Lifecycle: after_request
    @app.after_request
    def record_request_end(response: Response) -> Response:
        start_time = getattr(g, "start_time", None)
        duration_ms = (
            round((time.time() - start_time) * 1000, 2) if start_time else 0.0
        )

        user = getattr(g, "current_user", None)
        user_id = getattr(user, "id", None) if user else None

        client_ip = (
            request.headers.get("CF-Connecting-IP")
            or (request.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
            or request.remote_addr
        )

        log_data: Dict[str, Any] = {
            "event": "request_completed",
            "method": request.method,
            "path": request.path,
            "status": response.status_code,
            "duration_ms": duration_ms,
            "user_id": user_id,
            "ip": client_ip,
        }

        query_args = dict(request.args)
        if query_args:
            log_data["query"] = sanitize_data(query_args)

        if request.method in ("POST", "PUT", "PATCH") and request.is_json:
            payload = request.get_json(silent=True)
            if payload is not None:
                log_data["body"] = sanitize_data(payload)

        # Include database error summary if an error occurred in this request
        if hasattr(g, "last_db_error") and g.last_db_error:
            log_data["error_details"] = g.last_db_error

        status = response.status_code
        log_message = f"{request.method} {request.path} {status} ({duration_ms}ms)"

        if status >= 500:
            root_app_logger.error(log_message, extra={"extra_data": log_data})
        elif status >= 400:
            root_app_logger.warning(log_message, extra={"extra_data": log_data})
        else:
            root_app_logger.info(log_message, extra={"extra_data": log_data})

        # Echo correlation ID to response headers for frontend / client debugging
        response.headers["X-Request-ID"] = getattr(g, "request_id", "")
        return response

    # 6. Global Unhandled Exception Handler
    @app.errorhandler(Exception)
    def handle_unhandled_exception(e: Exception):
        if isinstance(e, HTTPException):
            return e
        root_app_logger.error(
            "Unhandled server exception: %s",
            e,
            exc_info=True,
            extra={
                "extra_data": {
                    "event": "unhandled_exception",
                    "error_type": type(e).__name__,
                }
            },
        )
        return {"error": "Internal server error"}, 500

    return root_app_logger
