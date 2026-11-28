const bcrypt = require('bcryptjs');
const pool = require('./db');

const [id, password] = process.argv.slice(2);

(async () => {
  const hash = await bcrypt.hash(password, 10);
  const [r] = await pool.query(
    'UPDATE students SET password_hash = ? WHERE student_number = ?',
    [hash, id]
  );
  console.log(r.affectedRows ? 'Password set' : 'Student not found');
  process.exit();
})();