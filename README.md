# Smart Calendar

> A cross-platform calendar app built with React Native (Expo) and a Python backend, backed by Supabase.

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [Team and Roles](#team-and-roles)
- [Development Workflow](#development-workflow)
- [Roadmap](#roadmap)

## Overview

Smart Calendar is a mobile-first calendar application. The frontend is an Expo / React Native app, and the backend is a Python service (`app.py`) that stores data in Supabase.

When it comes to scheduling, whether with friends or project team members, it can be hard to nail down a date and time that works for everyone. With SmartCalendar, that burden is eased by allowing users to create and share calendars with others in a way that allows for everyone's schedules to be viewed and events to be planned. 

## Features

- [ ] Create, edit, and delete calendars
- [ ] Create, edit, and delete events
- [ ] Create, edit, and delete groups
- [ ] Add and remove friends
- [ ] Invite friends to join groups
- [ ] Month / week / day views
- [ ] User accounts and authentication
- [ ] Notifications upon friend requests, acceptance/rejection, event changes/deletion
- [ ] Privacy settings for calendars

## Tech Stack

| Layer     | Technology                         |
| --------- | ---------------------------------- |
| Frontend  | React Native, Expo, npm            |
| Backend   | Python (`app.py`), virtualenv      |
| Database  | Supabase                           |
| Tooling   | VS Code, `run.sh` / `run.bat` scripts |

## Project Structure

```
SmartCalendar/
├── Backend/            # Python API server (app.py, requirements.txt, .env.example)
├── SmartCalendar/      # Expo / React Native frontend (.env.example)
├── .vscode/            # Shared editor settings
├── .agents/skills/     # AI agent skill definitions
├── run.sh              # Start backend + frontend (Linux/macOS)
├── run.bat             # Start backend + frontend (Windows)
└── skills-lock.json
```

## Getting Started

### Prerequisites

- Git
- Python 3 and `pip`
- Node.js and npm
- The Expo Go app on your phone (or an emulator)
- A Supabase project (URL and secret key)

### 1. Clone the repository

```bash
git clone git@github.com:Mena-GX/SmartCalendar.git
# or over HTTPS
git clone https://github.com/Mena-GX/SmartCalendar.git
cd SmartCalendar
```

### 2. Configure environment variables

See [Configuration](#configuration) below. You need `.env` files for both the backend and the frontend before running.

### 3. Run everything with the helper scripts

**Windows (PowerShell):**

```powershell
.\run.bat
```

**Linux / macOS:**

```bash
chmod +x ./run.sh && ./run.sh
```

### Manual setup (alternative)

**Backend**

```bash
cd Backend
python3 -m venv .venv

# Linux / macOS
source .venv/bin/activate
# Windows (PowerShell)
.\.venv\Scripts\Activate.ps1

pip install -r requirements.txt
python app.py
```

**Frontend**

```bash
cd SmartCalendar
npm install
npx expo start
```

Scan the QR code with Expo Go. Your phone and computer must be on the same network.

## Configuration

**Backend:** copy `Backend/.env.example` to `Backend/.env` and fill in:

| Variable | Description |
| -------- | ----------- |
| Supabase URL | Your Supabase project URL |
| Supabase secret key | Your Supabase service/secret key |

> Check `.env.example` for the exact variable names. Never commit `.env` files or secret keys.

**Frontend:** copy `SmartCalendar/.env.example` to `SmartCalendar/.env.local` and set:

```
EXPO_PUBLIC_API_URL=http://<YOUR_LAN_IP>:5000
```

Use your computer's LAN IP address (not `localhost`) so your phone can reach the backend.

## Team and Roles

| Name | Role | Responsibilities |
| ---- | ---- | ---------------- |
| Mena-GX | Frontend Developer / Project Manager | Built the React Native UI; coordinated tasks, timelines, and team communication |
| Ushnah | Frontend Developer | Built the React Native UI |
| Matt | Backend Developer | Supabase backend routes |
| Bodhi | Backend Developer | Supabase backend routes, integration with frontend, auth |
| Marcos | Backend Frontend Integration | Integrated backend protocols with frontend |
| Amber | Backend Developer | Supabase backend routes |

### My contributions

- Designed and implemented frontend screens and components in React Native / Expo
- Planned work, assigned tasks, and tracked progress across the team
- Ran check-ins and kept the team aligned on scope and deadlines

## Development Workflow

- Keep branching minimal. Work generally stays on the primary branch and is committed there.
- Commit small and often, with clear messages.
- Pull before you push to avoid conflicts.
- Never commit secrets or `.env` files.

## Roadmap

- [ ] Implementation of VT CRNs
- [ ] In app chatting system
- [ ] Dark Mode
- [ ] Offline support
- [ ] Automated tests

## License

MIT
