#!/usr/bin/env node
// expense-tracker.js — CLI Expense Tracker
// Usage: node expense-tracker.js [command] [options]

const fs   = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'expenses.json');

// ── Colours ───────────────────────────────────────────────────
const c = {
  reset:  '\x1b[0m',
  bold:   '\x1b[1m',
  red:    '\x1b[31m',
  green:  '\x1b[32m',
  yellow: '\x1b[33m',
  blue:   '\x1b[34m',
  cyan:   '\x1b[36m',
  gray:   '\x1b[90m',
};

const CATEGORIES = ['food','transport','rent','entertainment',
                    'health','utilities','shopping','other'];

// ── Data helpers ──────────────────────────────────────────────
function load() {
  if (!fs.existsSync(DATA_FILE)) return { expenses: [], budget: null };
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function save(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function nextId(expenses) {
  return expenses.length === 0 ? 1 :
    Math.max(...expenses.map(e => e.id)) + 1;
}

// ── Formatting ────────────────────────────────────────────────
function money(n) {
  return c.green + 'KES ' + Number(n).toLocaleString('en-KE',
    { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + c.reset;
}

function pad(str, len) {
  str = String(str);
  return str.length >= len ? str.slice(0, len) : str + ' '.repeat(len - str.length);
}

function printTable(rows, headers, widths) {
  const line = widths.map(w => '-'.repeat(w)).join('-+-');
  const head = headers.map((h,i) => pad(h, widths[i])).join(' | ');
  console.log(c.bold + head + c.reset);
  console.log(c.gray + line + c.reset);
  rows.forEach(row => {
    console.log(row.map((cell,i) => pad(cell, widths[i])).join(' | '));
  });
}

// ── Commands ──────────────────────────────────────────────────

// add <amount> <description> [category]
function addExpense(args) {
  const amount = parseFloat(args[0]);
  if (isNaN(amount) || amount <= 0) {
    console.error(c.red + 'Error: amount must be a positive number' + c.reset);
    process.exit(1);
  }
  const description = args[1];
  if (!description) {
    console.error(c.red + 'Error: description is required' + c.reset);
    process.exit(1);
  }
  const category = args[2] && CATEGORIES.includes(args[2].toLowerCase())
    ? args[2].toLowerCase() : 'other';

  const data = load();
  const expense = {
    id: nextId(data.expenses),
    date: new Date().toISOString().slice(0, 10),
    amount,
    description,
    category,
  };
  data.expenses.push(expense);
  save(data);

  console.log(c.green + '✔ Added expense #' + expense.id + c.reset);
  console.log('  ' + description + ' — KES ' + amount.toFixed(2) +
              ' (' + category + ')');

  // Budget warning
  if (data.budget) {
    const month = new Date().toISOString().slice(0, 7);
    const spent = data.expenses
      .filter(e => e.date.startsWith(month))
      .reduce((s, e) => s + e.amount, 0);
    if (spent > data.budget) {
      console.log(c.red + c.bold +
        '  ⚠ Warning: monthly budget exceeded! Spent KES ' +
        spent.toFixed(2) + ' / KES ' + data.budget + c.reset);
    } else {
      const pct = Math.round((spent / data.budget) * 100);
      console.log(c.yellow + '  Budget: KES ' + spent.toFixed(2) +
        ' / KES ' + data.budget + ' (' + pct + '%)' + c.reset);
    }
  }
}

// list [month YYYY-MM] [category]
function listExpenses(args) {
  const data = load();
  let expenses = data.expenses;

  const monthArg = args.find(a => /^\d{4}-\d{2}$/.test(a));
  const catArg   = args.find(a => CATEGORIES.includes(a));

  if (monthArg) expenses = expenses.filter(e => e.date.startsWith(monthArg));
  if (catArg)   expenses = expenses.filter(e => e.category === catArg);

  if (expenses.length === 0) {
    console.log(c.gray + 'No expenses found.' + c.reset);
    return;
  }

  console.log('');
  const rows = expenses.map(e => [
    String(e.id),
    e.date,
    e.category,
    'KES ' + e.amount.toFixed(2),
    e.description,
  ]);
  printTable(rows,
    ['ID', 'Date', 'Category', 'Amount', 'Description'],
    [4, 12, 14, 14, 30]);

  const total = expenses.reduce((s, e) => s + e.amount, 0);
  console.log(c.gray + '\nTotal: ' + c.reset + money(total));
  console.log('');
}

// delete <id>
function deleteExpense(args) {
  const id = parseInt(args[0]);
  if (isNaN(id)) {
    console.error(c.red + 'Error: provide a valid expense ID' + c.reset);
    process.exit(1);
  }
  const data = load();
  const idx = data.expenses.findIndex(e => e.id === id);
  if (idx === -1) {
    console.error(c.red + 'Error: expense #' + id + ' not found' + c.reset);
    process.exit(1);
  }
  const removed = data.expenses.splice(idx, 1)[0];
  save(data);
  console.log(c.green + '✔ Deleted expense #' + id +
    ' — ' + removed.description + c.reset);
}

// summary [month YYYY-MM]
function summary(args) {
  const data = load();
  const monthArg = args.find(a => /^\d{4}-\d{2}$/.test(a)) ||
                   new Date().toISOString().slice(0, 7);

  const monthly = data.expenses.filter(e => e.date.startsWith(monthArg));
  const total   = monthly.reduce((s, e) => s + e.amount, 0);

  console.log('');
  console.log(c.bold + c.cyan + '  Summary for ' + monthArg + c.reset);
  console.log('');

  // By category
  const byCategory = {};
  monthly.forEach(e => {
    byCategory[e.category] = (byCategory[e.category] || 0) + e.amount;
  });

  const rows = Object.entries(byCategory)
    .sort((a, b) => b[1] - a[1])
    .map(([cat, amt]) => [
      cat,
      'KES ' + amt.toFixed(2),
      Math.round((amt / total) * 100) + '%',
    ]);

  if (rows.length > 0) {
    printTable(rows, ['Category', 'Amount', 'Share'], [16, 16, 8]);
  } else {
    console.log(c.gray + '  No expenses this month.' + c.reset);
  }

  console.log('');
  console.log('  ' + c.bold + 'Total: ' + c.reset + money(total));

  if (data.budget) {
    const remaining = data.budget - total;
    const pct = Math.round((total / data.budget) * 100);
    console.log('  Budget: KES ' + data.budget +
      ' | Used: ' + pct + '% | Remaining: ' +
      (remaining >= 0
        ? c.green + 'KES ' + remaining.toFixed(2) + c.reset
        : c.red + '-KES ' + Math.abs(remaining).toFixed(2) + c.reset));
  }
  console.log('');
}

// budget <amount>
function setBudget(args) {
  const amount = parseFloat(args[0]);
  if (isNaN(amount) || amount <= 0) {
    console.error(c.red + 'Error: provide a valid budget amount' + c.reset);
    process.exit(1);
  }
  const data = load();
  data.budget = amount;
  save(data);
  console.log(c.green + '✔ Monthly budget set to KES ' + amount.toFixed(2) + c.reset);
}

// export [month]
function exportCsv(args) {
  const data = load();
  const monthArg = args.find(a => /^\d{4}-\d{2}$/.test(a));
  let expenses = monthArg
    ? data.expenses.filter(e => e.date.startsWith(monthArg))
    : data.expenses;

  const filename = (monthArg || 'all') + '-expenses.csv';
  const csv = ['id,date,category,amount,description',
    ...expenses.map(e =>
      `${e.id},${e.date},${e.category},${e.amount},"${e.description}"`)
  ].join('\n');

  fs.writeFileSync(filename, csv);
  console.log(c.green + '✔ Exported ' + expenses.length +
    ' expenses to ' + filename + c.reset);
}

// ── Help ──────────────────────────────────────────────────────
function help() {
  console.log(`
${c.bold}${c.cyan}  Expense Tracker CLI${c.reset}

  ${c.bold}Commands:${c.reset}
    add <amount> <description> [category]   Add a new expense
    list [YYYY-MM] [category]               List expenses
    delete <id>                             Delete an expense
    summary [YYYY-MM]                       Monthly summary by category
    budget <amount>                         Set monthly budget
    export [YYYY-MM]                        Export to CSV

  ${c.bold}Categories:${c.reset}
    ${CATEGORIES.join(', ')}

  ${c.bold}Examples:${c.reset}
    node expense-tracker.js add 250 "Lunch at Java" food
    node expense-tracker.js add 5000 "Monthly rent" rent
    node expense-tracker.js list 2026-05
    node expense-tracker.js summary
    node expense-tracker.js budget 50000
    node expense-tracker.js export 2026-05
`);
}

// ── Router ────────────────────────────────────────────────────
const [,, cmd, ...args] = process.argv;

switch (cmd) {
  case 'add':     addExpense(args);  break;
  case 'list':    listExpenses(args); break;
  case 'delete':  deleteExpense(args); break;
  case 'summary': summary(args);     break;
  case 'budget':  setBudget(args);   break;
  case 'export':  exportCsv(args);   break;
  default:        help();
}
