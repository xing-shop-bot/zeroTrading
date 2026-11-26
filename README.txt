ZORO TRADING - Login + Live Trading Dashboard
=============================================
Needs an internet connection (live market data comes from Binance's public feed).

OPTION 1 - No install
  Open index.html (double-click, or "Go Live" in VS Code).
  Accounts are saved in your browser (localStorage).

OPTION 2 - Real database (Node.js 18+)
  cd backend
  npm install
  npm start
  Open http://localhost:3000
  Accounts are saved in backend/orbit.db (SQLite).

LIVE NEWS + AI NEWS READER (English + Khmer)
  Overview shows the AI news reading and the latest headlines; the News tab shows the full feed.
  - Feed: asset news + world news that moves markets (Fed, inflation, oil, war, tariffs, dollar), in English and Khmer.
    Refreshes every 90 seconds while the tab is open (paused when hidden). New headlines get a NEW badge.
    Filters: language (All / English / Khmer) and topic (All / asset / World). Works on phones (no sideways scroll).
  - Reader: every headline gets BUY / SELL / NEUTRAL with the reasons in English and Khmer, then one overall
    BUY / SELL / WAIT with confidence, an easy explanation, and a "News + chart" check against the chart signal.
    It is a rule-based reader (keywords + market logic in news-ai.js), not a language model. Edit RULES there to tune it.
  - With the backend (Option 2), news is fetched by the server (backend/news.js, cached 60 s): reliable, no relays.
    Opened as a plain file, it falls back to free relay services (rss2json / allorigins), which can be slow or blocked.
  - Files: news-ai.js (reader) is loaded by index.html before terminal.js. Copy changed files to backend/public/.
Dashboard: real-time candlestick chart streamed over WebSocket (Binance, then Bybit; falls back to 2s polling if sockets are blocked).
Tick-by-tick candle updates, live trades feed with buy/sell pressure, sparklines, OHLC legend. Zoom with mouse wheel / pinch / + - buttons.

PLANS AND BILLING
-----------------
Normal: 3 signals/day (a daily use is cut only when the AI gives a signal with entry, SL and TP; WAIT or no plan is free). Pro: 15/day. VIP: unlimited. Trade plans (Overview, Terminal toolbar, Signals tab) are Pro and VIP only:
the server refuses Normal accounts (403) and each plan counts as one daily use. The badge at the top of the dashboard shows the current plan
and today's usage. The Billing tab shows the plans, a redeem box and the purchase history.
Real, enforced plans need the backend (Option 2). Opened as a plain file, plans are only a preview.

Selling plans (you are the seller):
  1. Edit BILL.contact (your Telegram link), BILL.pay and the prices in terminal.js (top of file), then copy
     terminal.js to backend/public/ if you changed the root copy.
  2. Customer presses "Get Pro/VIP", pays you (ABA, Wing, KHQR...), you make a code on the server:
       cd backend
       node codes.js new pro 30 1        (one Pro code, 30 days)
       node codes.js new vip 30 1        (one VIP code, 30 days)
  3. Send the code. The customer pastes it in Billing > Redeem and the plan switches on at once.
  New codes start with ZORO- (old ORBIT- codes that are still unused keep working).
  Other commands:  node codes.js set user@mail.com vip 30   |   node codes.js list
  The daily limit resets at midnight UTC+7. Change it with RESET_UTC_OFFSET_HOURS=<hours> when starting the server.
  Set JWT_SECRET to a long random value in production.
