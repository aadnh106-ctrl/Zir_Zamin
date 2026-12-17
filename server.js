/* Local dev runner (uses the same handler as Vercel serverless). */
'use strict';
const http = require('node:http');
const { handler, DATA } = require('./lib/server-core');

const PORT = Number(process.env.PORT || 8080);
const server = http.createServer(handler);

server.listen(PORT, '0.0.0.0', () => {
  console.log('??? ???? - ???? ???? ?????: http://127.0.0.1:' + PORT);
  console.log('?????? ?? ????? ' + DATA + ' ????? ??????.');
});
