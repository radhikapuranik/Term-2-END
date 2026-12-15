// ~100 liquid S&P-100-style stocks + macro ETFs. Sector map drives exclude_sectors config.
const S: Record<string, string> = {
  tech: "AAPL MSFT NVDA AVGO ORCL CRM ADBE AMD CSCO ACN IBM INTC QCOM TXN AMAT NOW INTU MU XLK",
  comm: "GOOGL META NFLX DIS CMCSA T VZ TMUS",
  consumer: "AMZN TSLA HD MCD NKE SBUX LOW BKNG TGT GM F",
  staples: "WMT COST PG KO PEP PM MDLZ MO CL",
  healthcare: "LLY UNH JNJ ABBV MRK TMO ABT PFE AMGN DHR BMY GILD CVS MDT ISRG XLV",
  financials: "JPM V MA BAC WFC GS MS AXP C BLK SCHW USB XLF",
  energy: "XOM CVX COP SLB EOG XLE",
  industrials: "GE CAT RTX HON UNP BA LMT UPS DE MMM",
  utilities: "NEE SO DUK",
  materials: "LIN",
  realestate: "AMT PLD",
  etf: "SPY QQQ IWM TLT",
};
export const SECTOR_OF: Record<string, string> = {};
for (const [sec, list] of Object.entries(S)) for (const t of list.split(" ")) SECTOR_OF[t] = sec;
export const UNIVERSE = Object.keys(SECTOR_OF);
export const MACRO_ETFS = ["SPY", "QQQ", "IWM", "XLF", "XLE", "XLK", "XLV", "TLT"];
export const sectorOf = (t: string) => SECTOR_OF[t] ?? "other";
// Sector aliases accepted from email parsing ("tech" == "technology").
export const SECTOR_ALIASES: Record<string, string> = {
  technology: "tech", it: "tech", semiconductors: "tech", "communication services": "comm", communications: "comm", media: "comm",
  "consumer discretionary": "consumer", retail: "consumer", "consumer staples": "staples", health: "healthcare", pharma: "healthcare",
  banks: "financials", finance: "financials", financial: "financials", oil: "energy", industrial: "industrials",
  "real estate": "realestate", reits: "realestate",
};
export const normSector = (s: string) => { const k = s.trim().toLowerCase(); return SECTOR_ALIASES[k] ?? k; };
