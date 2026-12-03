# Internal Service & Task Management Platform

A web-based internal platform designed to streamline IT service requests, task management, and IT operations within an organization.

## Overview

The platform provides a centralized interface for employees and IT administrators to submit, manage, track, and resolve service requests and internal tasks.

It aims to improve IT support workflows, enhance visibility, and simplify service management across departments.

## Key Features

- **Ticket Management** – Create, assign, track, and manage service requests.
- **Task Management** – Organize and monitor internal tasks.
- **User & Department Management** – Manage employees, roles, and departments.
- **Dashboard & Reports** – Monitor service activity and operational performance.
- **Asset Management** – Maintain an inventory of organizational IT equipment.
- **Notifications** – Email notifications and in-app alerts.
- **Audit Logging** – Track important administrative and system activities.
- **Backup Management** – Automated database and attachment backups.
- **Search** – Quickly find tickets and relevant information.

## Technology Stack

| Component | Technology |
|---|---|
| Backend | Node.js |
| Web Framework | Express.js |
| Database | SQLite |
| Frontend | HTML, CSS, JavaScript |
| Containerization | Docker |
| Deployment | Docker Compose |
| Email | Nodemailer |

## Running with Docker

### Prerequisites

- Docker Desktop
- Docker Compose

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
cd YOUR_REPOSITORY
```

### 2. Prepare persistent application data

The application requires its existing database and encryption key to be supplied separately.

Make sure the following files and directories are available before starting:

- `helpdesk.db`
- `secret.key`
- `uploads/`
- `backups/`
- `backup-status.json`
- `backup-config.json`

**Important:** These files contain application data, credentials or runtime state and are intentionally excluded from version control. Do not replace an existing `secret.key` when restoring an existing database.

### 3. Start the application

```bash
docker compose up -d --build
```

### 4. Access the application

Open:

```text
http://localhost
```

### 5. Check application status

```bash
docker compose ps
```

View application logs:

```bash
docker compose logs -f
```

Stop the application:

```bash
docker compose down
```

## Data Persistence

Docker Compose uses persistent host-mounted volumes for the database, encryption key, uploaded attachments, and backup files.

This allows application data to remain available across container recreation and image updates.

## Security Notes

- Never commit database files, encryption keys, uploaded files, backups, or environment files.
- Configure administrator credentials through environment variables when initializing a new database.
- Keep the encryption key secure and separate from source control.
- Restrict access to the application and its persistent data.

## Project Structure

```text
.
├── public/              # Frontend assets
├── server.js            # Application entry point
├── v2server.js          # Core application services
├── v2tasks-api.js       # Task management API
├── Dockerfile           # Docker image definition
├── docker-compose.yml   # Container configuration
├── package.json         # Dependencies and scripts
└── README.md            # Project documentation
```

## License

All rights reserved. This project is intended for internal organizational use. No license for redistribution or commercial reuse is granted.