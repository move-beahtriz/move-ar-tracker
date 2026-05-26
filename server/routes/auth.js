const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getRows, TABS } = require('../services/googleSheets');

router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }

  try {
    const rows = await getRows(TABS.USERS);
    // Users tab: col 0 = Username, col 1 = Password Hash
    const userRow = rows.find(({ row }) => row[0] === username);

    if (!userRow || !bcrypt.compareSync(password, userRow.row[1] || '')) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { username },
      process.env.JWT_SECRET || 'dev_secret',
      { expiresIn: '7d' }
    );
    res.json({ token, username });
  } catch (err) {
    console.error('[Auth] Login error:', err.message);
    res.status(500).json({ error: 'Auth service unavailable. Check Google Sheets configuration.' });
  }
});

module.exports = router;
