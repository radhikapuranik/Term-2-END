export const STEPS = [
  { t: "Reads", d: "Reads news and company filings", icon: "M4 5h12v14H4zM8 9h4M8 13h4" },
  { t: "Scores", d: "AI scores each story", icon: "M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" },
  { t: "Checks", d: "Strict safety rules check it", icon: "M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.500-7-10V6zM9 12l2 2 4-4" },
  { t: "Trades", d: "Places a practice trade", icon: "M4 16l5-5 4 4 7-8M15 7h5v5" },
  { t: "Learns", d: "Learns from the result. Sources that lead to losses count for less over time.", icon: "M4 12a8 8 0 1114 5M18 21v-4h-4" },
];
export const VIEWS = [
  ["Karthik", "Full detail: every trade, the reason, the news link and the daily running cost."],
  ["Family", "One family's share of the portfolio, in plain language."],
  ["Owner", "A one-screen summary for Mr Anand."],
];
export const CAN = ["Switch between the three views at the top.", "Pick any of the 14 families in the Family view.", "Click any trade to see why it was made.", "Click a news link to check the source yourself.", "Switch between light and dark mode.", "Reopen this guide any time with the ? button."];
export const CANT = ["Place or cancel trades.", "Change the rules.", "Log in or edit anything. The dashboard is read-only on purpose.", "See real money. It is practice money.", "Expect trades on quiet days. No good news means no trade, and the daily email says why."];
export const RULES = ["Never more than 10% of the portfolio in any one stock.", "Always keeps a reserve of cash.", "Sells within 3 trading days.", "Every trade needs a reason and a news link.", "Paper account only. No real money, ever.", "Can be paused by an email from Karthik."];
export const WORDS = [
  ["Equity", "The total value of the portfolio right now: cash plus the shares it holds."],
  ["P&L", "Profit and loss: how much money the portfolio has gained or lost."],
  ["Position", "Shares of one company that the portfolio currently holds."],
  ["Round trip", "One finished trade: a buy followed by a sell."],
  ["Trust score", "How much the system believes a news source, from 0 to 1. It drops after losing trades."],
  ["Paper trading", "Practising with pretend money in the real market."],
  ["Halted", "New buying is paused, for example after Karthik's email."],
];
