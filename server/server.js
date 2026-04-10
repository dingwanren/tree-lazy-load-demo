const jsonServer = require('json-server');

const server = jsonServer.create();
const router = jsonServer.router('db.json');
const middlewares = jsonServer.defaults();

server.use(middlewares);

// Custom route for fetching children with simulated delay and errors
server.get('/api/children', (req, res) => {
  const db = router.db; // lowdb instance
  const treeNodes = db.get('treeNodes').value();

  const parentId = req.query.parentId;

  // Parse parentId (could be null for root nodes)
  let parsedParentId;
  if (parentId === 'null' || parentId === null || parentId === undefined) {
    parsedParentId = null;
  } else {
    parsedParentId = Number(parentId);
  }

  // Filter children by parentId
  const children = treeNodes.filter(node => node.parentId === parsedParentId);

  // Simulate random delay (300ms - 2000ms)
  const delay = Math.floor(Math.random() * 1700) + 300;

  setTimeout(() => {
    // 30% chance of returning 500 error
    if (Math.random() < 0.85) {
      res.status(500).json({
        error: 'Internal Server Error - Simulated network error',
        message: '随机模拟的网络错误，请重试'
      });
      return;
    }

    res.json(children);
  }, delay);
});

// Use default router for other routes
server.use(router);

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`JSON Server is running on http://localhost:${PORT}`);
  console.log(`Test endpoint: http://localhost:${PORT}/api/children?parentId=null`);
});
