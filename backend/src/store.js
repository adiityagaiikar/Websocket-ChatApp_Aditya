const { LowSync, JSONFileSync } = require('lowdb');
const { join } = require('path');

function createStore() {
  const file = join(__dirname, '..', 'data', 'db.json');
  const adapter = new JSONFileSync(file);
  const db = new LowSync(adapter);
  
  try {
    // Ensure data directory exists
    const { mkdirSync } = require('fs');
    mkdirSync(join(__dirname, '..', 'data'), { recursive: true });
    
    db.read();
    
    // Initialize or validate data structure
    if (!db.data || !db.data.users || !db.data.messages) {
      db.data = {
        users: [
          {
            id: "user_aditya",
            username: "aditya",
            password: "$2a$08$yVlZURbYuD3Yj9qCGhmDye2mWCXsDqufmwu2plJuF/MDZXDLacVW."
          },
          {
            id: "user_rohan",
            username: "rohan",
            password: "$2a$08$yVlZURbYuD3Yj9qCGhmDye2mWCXsDqufmwu2plJuF/MDZXDLacVW."
          },
          {
            id: "user_harsh",
            username: "harsh",
            password: "$2a$08$yVlZURbYuD3Yj9qCGhmDye2mWCXsDqufmwu2plJuF/MDZXDLacVW."
          },
          {
            id: "user_siddharth",
            username: "siddharth",
            password: "$2a$08$yVlZURbYuD3Yj9qCGhmDye2mWCXsDqufmwu2plJuF/MDZXDLacVW."
          }
        ],
        messages: []
      };
      db.write();
    }
  } catch (err) {
    console.error('Database initialization error:', err);
    throw new Error('Failed to initialize database');
  }
  
  // Ensure write works properly
  db.write = () => {
    try {
      adapter.write(db.data);
      return true;
    } catch (err) {
      console.error('Write error:', err);
      return false;
    }
  };
  
  return db;
}

module.exports = { createStore };
