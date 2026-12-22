import { shots, still } from "../../residential-plate/still.mjs";

// The still drawings of the home services page, cut at build time.
export const getStaticPaths = () => Object.keys(shots).map((shot) => ({ params: { shot } }));
export const GET = ({ params }) => new Response(still(params.shot), { headers: { "content-type": "image/svg+xml" } });
