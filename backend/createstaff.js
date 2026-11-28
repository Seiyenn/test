const bcrypt = require('bcryptjs');
const pool = require('./db');

const [username, password, first, last, position, email] = process.argv.slice(2);

(async () => {
  const hash = await bcrypt.hash(password, 10);
  await pool.query(
    `INSERT INTO osas_staff
     (first_name, last_name, position, email, username, password_hash, role)
     VALUES (?, ?, ?, ?, ?, ?, 'Staff')`,
    [first, last, position, email, username, hash]
  );
  console.log('Staff created');
  process.exit();
})();