import { httpRouter } from "convex/server";
import { authComponent, createAuth } from "./auth";
import { calls, handle } from "./mcp";

const http = httpRouter();

authComponent.registerRoutes(http, createAuth);
http.route({ path: "/mcp", method: "POST", handler: handle });
http.route({ path: "/mcp/calls", method: "GET", handler: calls });

export default http;
