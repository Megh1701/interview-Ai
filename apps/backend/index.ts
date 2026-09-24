import "dotenv/config";
import { server } from "./src/app.ts";

const PORT = process.env.PORT || 3006;

server.listen(PORT, () => {
  console.log(`🚀 Backend server running at http://localhost:${PORT}`);
});

