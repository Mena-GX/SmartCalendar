import logging
import os
import smtplib
from email.message import EmailMessage

logger = logging.getLogger("smart_calendar.email")


def _get_smtp_config():
    """Reads SMTP configuration from the environment."""
    smtp_host = os.getenv("SMTP_HOST")
    smtp_port_raw = os.getenv("SMTP_PORT", "587")
    smtp_user = os.getenv("SMTP_USER")
    smtp_pass = os.getenv("SMTP_PASS")
    smtp_from = os.getenv("SMTP_FROM") or smtp_user
    use_ssl = os.getenv("SMTP_USE_SSL", "false").lower() in ("true", "1", "yes")

    try:
        smtp_port = int(smtp_port_raw)
    except (ValueError, TypeError):
        smtp_port = 587

    if not all([smtp_host, smtp_user, smtp_pass]):
        missing = []
        if not smtp_host:
            missing.append("SMTP_HOST")
        if not smtp_user:
            missing.append("SMTP_USER")
        if not smtp_pass:
            missing.append("SMTP_PASS")
        raise ValueError(f"SMTP configuration incomplete. Missing in .env: {', '.join(missing)}")

    return smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from, use_ssl


def _dispatch_email(msg: EmailMessage):
    """Connects to SMTP server and sends the prepared EmailMessage."""
    smtp_host, smtp_port, smtp_user, smtp_pass, _, use_ssl = _get_smtp_config()

    if use_ssl or smtp_port == 465:
        with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=15) as server:
            server.login(smtp_user, smtp_pass)
            server.send_message(msg)
    else:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
            server.starttls()
            server.login(smtp_user, smtp_pass)
            server.send_message(msg)


def send_invite_email(to_email: str, inviter_name: str) -> bool:
    """
    Sends a SmartCalendar app invitation email to a new user via SMTP.
    """
    smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from, _ = _get_smtp_config()

    msg = EmailMessage()
    msg["Subject"] = f"{inviter_name} invited you to SmartCalendar!"
    msg["From"] = smtp_from
    msg["To"] = to_email

    # Plain-text version
    text_content = f"""Hi there!

{inviter_name} has invited you to join SmartCalendar.

To get started:
1. Open or install the SmartCalendar app.
2. Sign up using this email address: {to_email}

Your shared events and group invitations will automatically be waiting for you once you sign in!

Best,
The SmartCalendar Team
"""
    msg.set_content(text_content)
    _dispatch_email(msg)
    logger.info("Sent invitation email to %s via SMTP", to_email)
    return True


def send_group_invite_email(to_email: str, inviter_name: str, group_name: str) -> bool:
    """
    Sends an invitation email inviting a user to join a specific group on SmartCalendar.
    """
    smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from, _ = _get_smtp_config()

    msg = EmailMessage()
    msg["Subject"] = f"{inviter_name} invited you to join '{group_name}' on SmartCalendar"
    msg["From"] = smtp_from
    msg["To"] = to_email

    text_content = f"""Hi there!

{inviter_name} has invited you to join the group '{group_name}' on SmartCalendar.

To join the group:
1. Open or install the SmartCalendar app.
2. Sign up using this email address: {to_email}

Once signed in, you will automatically be added to '{group_name}' and see all shared events!

Best,
The SmartCalendar Team
"""
    msg.set_content(text_content)
    _dispatch_email(msg)
    logger.info("Sent group invitation email to %s for group %s via SMTP", to_email, group_name)
    return True
