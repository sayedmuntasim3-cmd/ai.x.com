// node --import <this file>: the step reads this run's own picture bank first (scripts/run-bank.mjs). Nothing happens without one.
import { installRunBank } from "./run-bank.mjs";
try { await installRunBank("run"); } catch { /* the site's banks are read as before */ }
