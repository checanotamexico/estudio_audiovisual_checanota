import { CHARACTER_KEYS } from "./voices.js";
if (CHARACTER_KEYS.length !== 8) throw new Error("TEST FAILED: expected 8 stable character keys");
console.log("TEST PASSED: stable voice keys");
