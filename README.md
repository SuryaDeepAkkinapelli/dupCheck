# dupCheck

dupCheck is a web application that stops duplicate email subscriptions. It uses a Bloom Filter to quickly screen each email, and confirms possible matches in the database.

## Basic Features

- Subscribe with an email address, without creating duplicates
- Check whether an email is already on the list
- Import a mailing list from a CSV file
- Dashboard with subscriber and Bloom Filter statistics
- Benchmark comparing a Bloom Filter with a JavaScript Set
- "How it works" page showing how an email maps to bits

## Tech Stack

- **Frontend:** React, Vite, Recharts
- **Backend:** Node.js, Express
- **Database:** MongoDB

## Project Structure

```
dupCheck/
├── frontend/   # React user interface
├── backend/    # Express API, Bloom Filter and tests
└── docs/       # Benchmark results
```

## Getting Started

### Prerequisites

- Node.js 20.19+ or 22.12+
- A MongoDB database (local or MongoDB Atlas)
- Git

### Clone the Repository

```bash
git clone https://github.com/SuryaDeepAkkinapelli/dupCheck.git
cd dupCheck
```

### Backend Setup

Create a file named `.env` inside the `backend` folder:

```
MONGODB_URI=your_mongodb_connection_string
PORT=3000
```

Include a database name in the connection string, for example `.../dupcheck`.

Then run:

```bash
cd backend
npm install
npm start
```

### Frontend Setup

Open a second terminal in the `dupCheck` folder:

```bash
cd frontend
npm install
npm run dev
```

Open the address shown in the terminal, usually http://localhost:5173.

### Run Tests

```bash
cd backend
npm test
```

## CSV Import Format

The file needs a header column named `email`, with a maximum size of 2 MB and 20,000 rows.

## Team

- Dahipalle Krishna
- Sainath Reddy Kesireddy
- Suryadeep Akkinapelli