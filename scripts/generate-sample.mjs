/**
 * Generates a sample data/data.xlsx so the app works out of the box.
 * Run with: npm run generate:sample
 * Replace data/data.xlsx with your own workbook to use real data.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as XLSX from "xlsx";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, "..", "data");
mkdirSync(dataDir, { recursive: true });

const sales = [
  { Month: "January", Region: "North", Product: "Widget", "Units Sold": 120, Revenue: 14400 },
  { Month: "January", Region: "South", Product: "Widget", "Units Sold": 90, Revenue: 10800 },
  { Month: "January", Region: "North", Product: "Gadget", "Units Sold": 60, Revenue: 12000 },
  { Month: "February", Region: "North", Product: "Widget", "Units Sold": 150, Revenue: 18000 },
  { Month: "February", Region: "South", Product: "Gadget", "Units Sold": 80, Revenue: 16000 },
  { Month: "February", Region: "West", Product: "Widget", "Units Sold": 110, Revenue: 13200 },
  { Month: "March", Region: "North", Product: "Gadget", "Units Sold": 95, Revenue: 19000 },
  { Month: "March", Region: "South", Product: "Widget", "Units Sold": 130, Revenue: 15600 },
  { Month: "March", Region: "West", Product: "Gadget", "Units Sold": 70, Revenue: 14000 },
];

const employees = [
  { Name: "Alice Chen", Department: "Sales", "Hire Year": 2019, "Salary (USD)": 82000 },
  { Name: "Brian Ortiz", Department: "Engineering", "Hire Year": 2021, "Salary (USD)": 105000 },
  { Name: "Carla Diaz", Department: "Engineering", "Hire Year": 2018, "Salary (USD)": 118000 },
  { Name: "Derek Smith", Department: "Marketing", "Hire Year": 2022, "Salary (USD)": 71000 },
  { Name: "Eva Larsson", Department: "Sales", "Hire Year": 2020, "Salary (USD)": 90000 },
];

const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(sales), "Sales");
XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(employees), "Employees");

const outPath = join(dataDir, "data.xlsx");
const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
writeFileSync(outPath, buffer);

console.log(`Wrote sample workbook to ${outPath}`);
console.log(`  Sales: ${sales.length} rows, Employees: ${employees.length} rows`);
