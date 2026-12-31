// The runtime (runtime/, unchanged) writes its own texts in English. On the Chinese page this file puts Chinese words in their place.
// It only changes texts and hints that are in the list below; an unknown text stays as it is.

const WORDS = new Map(Object.entries({
  'API key required': '需要 AI 金鑰',
  'LLM configured — awaiting verification': '已有金鑰，尚未測試',
  'LLM ERROR — not verified': 'AI 模型沒有回應',
  '⚙ Developer': '⚙ 開發者',
  'Show the technical execution trace': '顯示每一步的技術記錄',
  'Type a request…': '寫一句：去哪裏、幾點、車幾高',
  'Add guidance while the agents work…': '還可以補充',
  Send: '送出',
  Update: '補充',
  Stop: '停止',
  'New chat': '新對話',
  'Clear conversation history': '清除這段對話',
  '⚙ AI model settings': '⚙ AI 模型設定',
  'AI model settings': 'AI 模型設定',
  'API key': 'API 金鑰',
  'Paste your API key': '貼上你的 API 金鑰',
  'Advanced settings (optional)': '進階設定（可不填）',
  'Advanced settings': '進階設定',
  'Save and start': '儲存並開始',
  'Delete setup': '刪除設定',
  'Connect with OpenRouter': '用 OpenRouter 連接',
  'Connect with Otari': '用 Otari 連接',
  or: '或',
  Agents: '智能體',
  Agent: '智能體',
  'Provider presets': '供應商',
  Provider: '供應商',
  'Setup name (optional)': '設定名稱（可不填）',
  'Model (optional)': '模型（可不填）',
  Model: '模型',
  'Provider URL (optional)': '供應商網址（可不填）',
  "Uses this site's model": '用本站建議的模型',
  'Uses the configured default': '用預設網址',
  Close: '關閉',
  'Saved setup': '已存設定',
  'Save setup': '儲存設定',
  "Don't have an API key?": '未有 API 金鑰？',
  'An API key is a private code from an AI provider. It lets this page use that provider for you; it is not your password.': 'API 金鑰是 AI 供應商給你的私人代碼，讓這一頁代你使用它的模型。它不是你的密碼。',
  'What is an API key and how do I get one?': '什麼是 API 金鑰？怎樣取得？',
  'Choose a provider below and create a key. Its recommended settings will be filled in for you.': '在下面選一個供應商並建立金鑰，建議的設定會自動填好。',
  'Free tiers have usage limits and may vary by region. Other providers may require billing.': '免費方案有用量限制，因地區而異。其他供應商可能收費。',
  'Manage this key on OpenRouter': '在 OpenRouter 管理這條金鑰',
  'Manage this key on Otari': '在 Otari 管理這條金鑰',
  'See what it spends, set a spending limit, or revoke it.': '查看用量、設定上限，或撤銷。',
  'See what it spends, or revoke it.': '查看用量，或撤銷。',
  'Connect with Otari (US)': '用 Otari 連接（美國）',
  'Connect with Otari (EU)': '用 Otari 連接（歐盟）',
  'Connect with Otari: pick the region your Otari account is in, sign in to otari.ai and approve a key for this site, with nothing to copy. You choose its spending limit and when it expires.': '用 Otari 連接：選擇帳戶所在地區，登入 otari.ai，批准一條給本站的金鑰，不用複製。上限和期限由你決定。',
  'Connect with OpenRouter: sign in and approve a key for this site, with nothing to copy. It uses a free model, which has a daily limit.': '用 OpenRouter 連接：登入並批准一條給本站的金鑰，不用複製。它用免費模型，每日有用量上限。',
  'Agents working for you': '正在工作的智能體',
  'Ready when you are.': '可以開始。',
  'Done — see your answer on the left.': '完成，請看答案。',
  'Agent graph & origins': '智能體和來源',
  'Execution log': '執行記錄',
  'Free tier': '有免費用量',
  'Billing may be required': '可能要付費',
  'Custom / unsaved': '自訂，未儲存',
  'In use: no key yet': '使用中：未有金鑰',
  'Your browser sends your key directly to the Provider URL above.': '瀏覽器會把金鑰直接送到上面的供應商網址。',
  'You confirm actions that cannot be undone before they run. Other actions run right away.': '這些動作只改變這一頁的畫面，都可以改回來。',
}));

/** Texts with a number or a list in them. */
const PATTERNS = [
  [/^To start, connect an AI provider\. .*Connect with OpenRouter.*$/, () => '先連接一個 AI 供應商：在「⚙ AI 模型設定」按「用 OpenRouter 連接」；或者選一個供應商，在它的網站建立金鑰，貼到「API 金鑰」一欄，再按「儲存並開始」。金鑰存在這個瀏覽器。'],
  [/^(\d+) website actions connected$/, (found) => `已連接${found[1]}個頁面動作`],
  [/^Actions: (.*)\.$/, (found) => `動作：${found[1].replace(/, /g, '、')}。`],
  [/^● real LLM \((.*)\)$/, (found) => `● AI 模型：${found[1]}`],
  [/^Running (\S+?)…$/, (found) => `正在執行 ${found[1]}`],
  [/^(\d+) events$/, (found) => `${found[1]}項`],
];

const swap = (text) => {
  const bare = text.trim();
  const word = WORDS.get(bare) ?? PATTERNS.map(([pattern, write]) => { const found = pattern.exec(bare); return found && write(found); }).find(Boolean);
  return word === undefined ? null : text.replace(bare, () => word);
};

/** The English text of each node that was changed, so that the page can go back to English. */
const changed = new Map();
let on = false;

/** Change the texts under one part of the page. */
function translate(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts = [];
  if (root.nodeType === Node.TEXT_NODE) texts.push(root);
  while (walker.nextNode()) texts.push(walker.currentNode);
  for (const node of texts) {
    // What somebody has written or a model has answered stays as it is.
    if (node.parentElement?.closest('.ns-msg:not(.ns-consent)')) continue;
    const word = swap(node.data);
    if (word !== null && word !== node.data) {
      changed.set(node, { from: node.data, to: word });
      node.data = word;
    }
  }
  const parts = root.nodeType === Node.ELEMENT_NODE ? [root, ...root.querySelectorAll('[placeholder], [title], [aria-label]')] : [];
  for (const part of parts) {
    for (const name of ['placeholder', 'title', 'aria-label']) {
      const word = part.hasAttribute(name) ? swap(part.getAttribute(name)) : null;
      if (word !== null) {
        changed.set(part.getAttributeNode(name), { from: part.getAttribute(name), to: word });
        part.setAttribute(name, word);
      }
    }
  }
}

let watching = false;
/** Keep the runtime's part of the page in Chinese, also when it writes something new. */
export function speakChinese(app) {
  on = true;
  translate(app);
  if (watching) return;
  watching = true;
  new MutationObserver((changes) => {
    if (!on) return;
    for (const { type, target, addedNodes } of changes) {
      if (type === 'childList') addedNodes.forEach((node) => translate(node));
      else translate(target);
    }
  }).observe(app, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label'] });
}

/** Back to the runtime's own words. */
export function speakEnglish() {
  on = false;
  for (const [node, { from, to }] of changed) {
    if (node.nodeType === Node.TEXT_NODE && node.data === to) node.data = from;
    else if (node.nodeType === Node.ATTRIBUTE_NODE && node.value === to) node.value = from;
  }
  changed.clear();
}
