import config from "@monsieurtis/eslint-config/react";

// The services are packages of their own, checked with their own rules.
export default [{ ignores: ["services/**"] }, ...config];
