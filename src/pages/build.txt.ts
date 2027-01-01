/** Which version is online. The workspace reads this to know when a writeup has gone live. */
export const GET = () => new Response(process.env.GITHUB_SHA ?? 'local');
