# Experiment 4 — GraphQL API using Express

Run `npm install`, then `npm start`. Open http://localhost:4000/graphql. GraphiQL is enabled for testing.

Example query:
```graphql
{
  hello
  students { id name branch semester cgpa }
  studentsByBranch(branch: "CSE-DS") { id name branch semester cgpa }
}
```

Example mutation:
```graphql
mutation {
  addStudent(name: "Neha", branch: "CSE", semester: 3, cgpa: 8.7) {
    id name branch semester cgpa
  }
}
```
