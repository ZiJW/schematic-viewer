import { build } from "../schematic-viewer/node_modules/esbuild/lib/main.js";
import { resolve } from "node:path";
for (const repo of ["baseline", "schematic-viewer"]) {
	await build({
		stdin: {
			loader: "tsx",
			resolveDir: resolve(repo),
			contents: `
      import { createRoot } from "react-dom/client"
      import { SchematicViewer } from "./lib/components/SchematicViewer"
      import board from "./examples/wifi-smart-switch.circuit.json"
      createRoot(document.getElementById('root')).render(<SchematicViewer circuitJson={board} containerStyle={{width:"100vw",height:"100vh"}} />)
    `,
		},
		tsconfig: resolve(repo, "tsconfig.json"),
		define: { "process.env.NODE_ENV": '"production"' },
		jsx: "automatic",
		platform: "browser",
		bundle: true,
		format: "iife",
		outfile: resolve("evidence", repo + "-render.js"),
	});
}
