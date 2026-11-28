const bcrypt = require('bcryptjs');
const pool = require('./db');

const [login, password] = process.argv.slice(2);

(async () => {
  const hash = await bcrypt.hash(password, 10);
  const [r] = await pool.query(
    'UPDATE osas_staff SET password_hash = ? WHERE username = ? OR email = ?',
    [hash, login, login]
  );
  console.log(r.affectedRows ? 'Password set' : 'User not found');
  process.exit();
})();