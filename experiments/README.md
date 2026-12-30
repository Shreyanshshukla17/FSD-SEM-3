# FSD Workshop-I — Experiments 1 to 9

These programs have been rewritten using the uploaded **FSD EXPERIMENT 1 SEM 3** practical file as the reference. The code follows its objectives, filenames, sample data, routes, ports, MongoDB database/collection names, and overall approach.

## Experiments included

1. Node.js EventEmitter, DOM-like events, and event loop
2. File and folder CRUD using the synchronous `fs` module
3. HTTP server returning Hello World with status and headers
4. GraphQL API using Express, `express-graphql`, and an in-memory student list
5. GET, POST, PUT, DELETE routes using Node.js `http`
6. Express routes serving separate HTML files using `fs`
7. Create `studentDB` and `students` in MongoDB
8. Mongoose student API and MongoDB CRUD operations
9. Express + Mongoose REST API for students

**Note:** The supplied practical file contains Experiments 1–9. It does not provide practical code for Experiments 10–12, so those have intentionally not been added.

## Requirements
- Node.js (18 or newer recommended) and npm
- MongoDB Community Server running locally for Experiments 7–9
- `mongosh` for Experiment 7
- Postman or curl for testing API routes

## Run
Open the folder for an experiment in VS Code. For a folder containing `package.json`, run `npm install` once, then `npm start`. For plain Node.js files, run `node filename.js`.

MongoDB connection used in the practicals: `mongodb://127.0.0.1:27017/studentDB` (or `mongodb://localhost:27017/studentDB` where shown). Start MongoDB before Experiments 7–9.

See each experiment's README for commands, URLs, and sample requests. API data is stored in the local MongoDB database except Experiment 4 and Experiment 5, which use in-memory data and reset when their servers restart.
