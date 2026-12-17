import { endpoint } from './verify.mjs';
Deno.serve((request: Request) => endpoint(request, (name: string) => Deno.env.get(name)));
