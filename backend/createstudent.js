const bcrypt = require('bcryptjs');
const pool = require('./db');

const [number, password, first, last, email, course, year] = process.argv.slice(2);

(async () => {
  const hash = await bcrypt.hash(password, 10);
  await pool.query(
    `INSERT INTO students
     (student_number, first_name, last_name, email, course, year_level,
      registration_date, created_date, password_hash)
     VALUES (?, ?, ?, ?, ?, ?, CURDATE(), NOW(), ?)`,
    [number, first, last, email, course, year, hash]
  );
  console.log('Student created');
  process.exit();
})();