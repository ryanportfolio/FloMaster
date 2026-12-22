// Starts every hull chart on the page, and the sea on it. Loaded by ZipChart.astro after the page
// has loaded.
import { initChart } from "./chart";
import { initSea } from "./sea";
document.querySelectorAll<HTMLElement>("[data-zipchart]").forEach((root) => initSea(root, initChart(root)));
