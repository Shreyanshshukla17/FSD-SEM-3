// CRUD operations on files and folders using the fs module
const fs = require('fs');

// CREATE (write) a file
fs.writeFileSync('SecAstudent.txt', 'Hello there ! This is experiment no. 2 of FSD-1 workshop', 'utf-8');
console.log('File is written / created successfully');

fs.writeFileSync('Apurva.txt', 'Hello', 'utf-8');

// READ a file
const data = fs.readFileSync('SecAstudent.txt', 'utf-8');
console.log('File content is given as :', data);

// UPDATE (append) a file
fs.appendFileSync('SecAstudent.txt', '\n This is a new line', 'utf-8');
console.log('File is updated successfully');

// DELETE a file
fs.unlinkSync('Apurva.txt');
console.log('File is deleted successfully');

// CREATE folders
if (!fs.existsSync('Sample Folder')) fs.mkdirSync('Sample Folder');
if (!fs.existsSync('Sample Folder/Second Folder')) fs.mkdirSync('Sample Folder/Second Folder');
console.log('New Folder is created successfully');

// DELETE the inner folder
if (fs.existsSync('Sample Folder/Second Folder')) {
  fs.rmdirSync('Sample Folder/Second Folder');
}
console.log('Folder is deleted successfully');

// CHECK whether a file exists
if (fs.existsSync('SecAstudent.txt')) {
  console.log('File exists');
} else {
  console.log('File does not exist . Create the file first');
}
