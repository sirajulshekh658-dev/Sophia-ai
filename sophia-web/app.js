const $ = (selector) => document.querySelector(selector);
let activeUser = null;
let googleCredential = sessionStorage.getItem("sophia.googleCredential") || "";
const storage = {
  key(key) { return activeUser ? `sophia.user.${activeUser.sub}.${key}` : `sophia.anonymous.${key}`; },
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(this.key(key))) ?? fallback; }
    catch { return fallback; }
  },
  set(key, value) { localStorage.setItem(this.key(key), JSON.stringify(value)); }
};
let state = {messages: [], tasks: [], memories: [], name: "", voice: false};
function loadUserState() {
  state = {
    messages: storage.get("messages", []),
    tasks: storage.get("tasks", []),
    memories: storage.get("memories", []),
    name: storage.get("name", activeUser.name || ""),
    voice: storage.get("voice", false)
  };
  $("#profileName").textContent = state.name || activeUser.name || "ব্যবহারকারী";
  $("#profileEmail").textContent = activeUser.email;
  const avatar = document.querySelector(".avatar");
  avatar.textContent = (state.name || activeUser.name || "S").slice(0, 1).toUpperCase();
  renderHistory();
  renderTasks();
  renderMemory();
}

const els = {
  messages: $("#messages"), welcome: $("#welcome"), input: $("#messageInput"),
  chatScroll: $("#chatScroll"), taskList: $("#taskList"), taskCount: $("#taskCount"),
  memoryList: $("#memoryList"), sidebar: $("#sidebar")
};

function escapeHTML(value) {
  const div = document.createElement("div");
  div.textContent = value;
  return div.innerHTML;
}

function addMessage(text, role) {
  const item = document.createElement("div");
  item.className = `message ${role}`;
  const label = document.createElement("span");
  label.className = "message-label";
  label.textContent = role === "ai" ? "SOPHIA" : "YOU";
  const body = document.createElement("span");
  body.innerHTML = escapeHTML(text);
  item.append(label, body);
  els.messages.append(item);
  els.welcome.style.display = "none";
  els.chatScroll.scrollTop = els.chatScroll.scrollHeight;
  return item;
}

function saveMessages() { storage.set("messages", state.messages); }

function renderHistory() {
  els.messages.innerHTML = "";
  if (!state.messages.length) {
    els.welcome.style.display = "";
  } else {
    els.welcome.style.display = "none";
    state.messages.forEach(({text, role}) => addMessage(text, role));
  }
}

function banglaNumber(number) {
  return String(number).replace(/\d/g, (digit) => "০১২৩৪৫৬৭৮৯"[digit]);
}

async function sendMessage(text) {
  text = text.trim();
  if (!text) return;
  state.messages.push({text, role:"user"});
  addMessage(text, "user");
  els.input.value = "";
  els.input.style.height = "";
  saveMessages();

  const typing = addMessage("লিখছি…", "ai");
  try {
    const rememberMatch = text.match(/^(?:please\s+)?remember(?:\s+that)?\s+|^মনে রাখ(?:ো|বে)?(?:\s+যে)?\s*/iu);
    if (rememberMatch) {
      const memory = text.slice(rememberMatch[0].length).trim();
      if (memory && !state.memories.includes(memory)) {
        state.memories.push(memory);
        storage.set("memories", state.memories);
        renderMemory();
      }
      const reply = memory ? `মনে রাখলাম: “${memory}”` : "কী মনে রাখতে হবে তা লিখুন।";
      typing.remove();
      state.messages.push({text: reply, role:"ai"});
      addMessage(reply, "ai");
      saveMessages();
      if (state.voice) speak(reply);
      return;
    }

    const timeQuestion = /(?:\b(?:time|date|today|current time|current date)\b|সময়|সময়|তারিখ|আজকে|আজ কত)/iu.test(text);
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const response = timeQuestion
      ? await fetch(`/api/time?timeZone=${encodeURIComponent(timeZone)}&locale=${/[\u0980-\u09ff]/u.test(text) ? "bn" : "en"}`)
      : await fetch("/api/chat", {
        method: "POST",
        headers: {"Content-Type": "application/json", ...(googleCredential ? {Authorization: `Bearer ${googleCredential}`} : {})},
        body: JSON.stringify({
          messages: state.messages.slice(-20).map(({text: content, role}) => ({
            role: role === "user" ? "user" : "assistant",
            content
          })),
          memories: state.memories,
          name: state.name
        })
      });
    const result = await response.json();
    if (!response.ok) {
      const error = new Error(result.error?.message || "The assistant service is unavailable.");
      error.code = result.error?.code;
      throw error;
    }

    typing.remove();
    const reply = result.answer;
    state.messages.push({text: reply, role:"ai"});
    addMessage(reply, "ai");
    saveMessages();
    if (state.voice) speak(reply);
  } catch (error) {
    typing.remove();
    const message = error.code === "authentication_required"
      ? "আপনার Google লগইনের মেয়াদ শেষ হয়েছে। আবার Google দিয়ে লগইন করুন।"
      : error.code === "ai_not_configured"
      ? "AI এখনো সেট আপ করা হয়নি। সার্ভারের API Key পরীক্ষা করুন।"
        : error.code === "ai_unavailable"
        ? (error.message || "এই মুহূর্তে AI সেবায় সংযোগ করা যাচ্ছে না।")
        : (error.message || "বার্তাটি পাঠানো যায়নি। আবার চেষ্টা করুন।");
    addMessage(message, "ai");
    console.error("SOPHIA request failed:", error);
  }
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "bn-BD";
  utterance.rate = 0.95;
  speechSynthesis.speak(utterance);
}

function renderTasks() {
  els.taskCount.textContent = String(state.tasks.filter(task => !task.done).length);
  if (!state.tasks.length) {
    els.taskList.innerHTML = '<div class="empty">এখনো কোনো কাজ যোগ করা হয়নি</div>';
    return;
  }
  els.taskList.innerHTML = state.tasks.map((task, index) => `
    <div class="task-item ${task.done ? "done" : ""}">
      <button class="task-check" data-task-toggle="${index}" aria-label="কাজ সম্পন্ন">${task.done ? "✓" : ""}</button>
      <span>${escapeHTML(task.text)}</span>
      <button data-task-delete="${index}" aria-label="মুছুন">×</button>
    </div>`).join("");
}

function renderMemory() {
  if (!state.memories.length) {
    els.memoryList.innerHTML = '<div class="empty">এখনো কোনো স্মৃতি সংরক্ষণ করা হয়নি</div>';
    return;
  }
  els.memoryList.innerHTML = state.memories.map((memory, index) => `
    <div class="memory-item">
      <span>${escapeHTML(memory)}</span>
      <button data-memory-delete="${index}" aria-label="মুছুন">×</button>
    </div>`).join("");
}

$("#composer").addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage(els.input.value);
});
els.input.addEventListener("input", () => {
  els.input.style.height = "42px";
  els.input.style.height = Math.min(100, els.input.scrollHeight) + "px";
});
els.input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    $("#composer").requestSubmit();
  }
});

$("#quickActions").addEventListener("click", (event) => {
  const button = event.target.closest("[data-prompt]");
  if (button) sendMessage(button.dataset.prompt);
});

$("#newChat").addEventListener("click", () => {
  state.messages = [];
  storage.set("messages", []);
  renderHistory();
  switchView("chat");
});

document.querySelectorAll("[data-view]").forEach(button => {
  button.addEventListener("click", () => switchView(button.dataset.view));
});

function switchView(view) {
  document.querySelectorAll(".view").forEach(el => el.classList.toggle("active", el.id === `${view}View`));
  document.querySelectorAll("[data-view]").forEach(el => el.classList.toggle("active", el.dataset.view === view));
  els.sidebar.classList.remove("open");
  if (view === "tasks") renderTasks();
  if (view === "memory") renderMemory();
}

$("#taskForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("#taskInput");
  const text = input.value.trim();
  if (!text) return;
  state.tasks.push({text, done:false});
  storage.set("tasks", state.tasks);
  input.value = "";
  renderTasks();
});

els.taskList.addEventListener("click", (event) => {
  const toggle = event.target.closest("[data-task-toggle]");
  const remove = event.target.closest("[data-task-delete]");
  if (toggle) {
    const index = Number(toggle.dataset.taskToggle);
    state.tasks[index].done = !state.tasks[index].done;
  } else if (remove) {
    state.tasks.splice(Number(remove.dataset.taskDelete), 1);
  } else {
    return;
  }
  storage.set("tasks", state.tasks);
  renderTasks();
});

$("#memoryForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("#memoryInput");
  const text = input.value.trim();
  if (!text) return;
  state.memories.push(text);
  storage.set("memories", state.memories);
  input.value = "";
  renderMemory();
});

els.memoryList.addEventListener("click", (event) => {
  const remove = event.target.closest("[data-memory-delete]");
  if (!remove) return;
  state.memories.splice(Number(remove.dataset.memoryDelete), 1);
  storage.set("memories", state.memories);
  renderMemory();
});

$("#menuButton").addEventListener("click", () => els.sidebar.classList.toggle("open"));
$("#settingsButton").addEventListener("click", () => {
  $("#nameInput").value = state.name;
  $("#voiceToggle").checked = state.voice;
  $("#settingsDialog").showModal();
});
$("#saveSettings").addEventListener("click", () => {
  state.name = $("#nameInput").value.trim();
  state.voice = $("#voiceToggle").checked;
  storage.set("name", state.name);
  storage.set("voice", state.voice);
  $("#profileName").textContent = state.name || activeUser?.name || "ব্যবহারকারী";
});

$("#profileName").textContent = state.name || "ব্যবহারকারী";

let recognition = null;
if ("SpeechRecognition" in window || "webkitSpeechRecognition" in window) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SpeechRecognition();
  recognition.lang = "bn-BD";
  recognition.interimResults = false;
  recognition.onresult = (event) => {
    const text = event.results[0][0].transcript;
    sendMessage(text);
  };
  recognition.onend = () => $("#micButton").classList.remove("listening");
  recognition.onerror = () => $("#micButton").classList.remove("listening");
}

function toggleVoiceInput() {
  if (!recognition) {
    addMessage("এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়।", "ai");
    return;
  }
  $("#micButton").classList.add("listening");
  try { recognition.start(); }
  catch { recognition.stop(); }
}
$("#micButton").addEventListener("click", toggleVoiceInput);
$("#voiceHeader").addEventListener("click", () => {
  state.voice = !state.voice;
  storage.set("voice", state.voice);
  $("#statusText").textContent = state.voice ? "ভয়েস উত্তর চালু আছে" : "সফিয়া অনলাইনে আছে";
});

const authGate = $("#authGate");
const appShell = $("#appShell");
const authMessage = $("#authMessage");

function showAuth(message) {
  activeUser = null;
  googleCredential = "";
  sessionStorage.removeItem("sophia.googleCredential");
  appShell.hidden = true;
  authGate.hidden = false;
  authMessage.textContent = message;
}

async function acceptGoogleCredential(credential) {
  authMessage.textContent = "Google অ্যাকাউন্ট যাচাই করা হচ্ছে…";
  try {
    const response = await fetch("/api/auth/verify", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({credential})
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message || "Google লগইন সম্পন্ন হয়নি।");
    activeUser = result.user;
    googleCredential = credential;
    sessionStorage.setItem("sophia.googleCredential", credential);
    loadUserState();
    authGate.hidden = true;
    appShell.hidden = false;
    refreshServiceStatus();
  } catch (error) {
    showAuth(error.message || "Google দিয়ে লগইন করা যায়নি।");
  }
}

window.handleGoogleSignIn = (response) => {
  if (response?.credential) acceptGoogleCredential(response.credential);
  else authMessage.textContent = "Google থেকে লগইন তথ্য পাওয়া যায়নি।";
};

$("#signOutButton").addEventListener("click", () => {
  if (window.google?.accounts?.id) google.accounts.id.disableAutoSelect();
  showAuth("আপনি লগআউট করেছেন। আবার প্রবেশ করতে Google দিয়ে লগইন করুন।");
});

async function initializeGoogleSignIn() {
  try {
    const response = await fetch("/api/config", {cache: "no-store"});
    const config = await response.json();
    if (!config.googleSignInEnabled || !config.googleClientId) {
      authMessage.textContent = "Google লগইন চালু করতে Render-এ GOOGLE_CLIENT_ID যোগ করতে হবে।";
      return;
    }
    const waitForGoogle = () => new Promise((resolve, reject) => {
      const started = Date.now();
      const timer = setInterval(() => {
        if (window.google?.accounts?.id) { clearInterval(timer); resolve(); }
        else if (Date.now() - started > 12000) { clearInterval(timer); reject(new Error("Google Sign-In লোড হয়নি। পেজ রিফ্রেশ করুন।")); }
      }, 100);
    });
    await waitForGoogle();
    google.accounts.id.initialize({
      client_id: config.googleClientId,
      callback: window.handleGoogleSignIn,
      auto_select: false
    });
    google.accounts.id.renderButton($("#googleSignInButton"), {
      type: "standard", theme: "filled_black", size: "large",
      text: "continue_with", shape: "pill",
      width: Math.min(320, window.innerWidth - 72), logo_alignment: "left"
    });
    if (googleCredential) await acceptGoogleCredential(googleCredential);
    else authMessage.textContent = "প্রবেশ করতে Google বোতাম চাপুন।";
  } catch (error) {
    authMessage.textContent = error.message || "Google লগইন প্রস্তুত করা যায়নি।";
  }
}

initializeGoogleSignIn();

let deferredInstall = null;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstall = event;
  $("#installBanner").hidden = false;
});
$("#installButton").addEventListener("click", async () => {
  if (!deferredInstall) {
    $("#installBanner").hidden = true;
    return;
  }
  deferredInstall.prompt();
  await deferredInstall.userChoice;
  deferredInstall = null;
  $("#installBanner").hidden = true;
});
$("#dismissInstall").addEventListener("click", () => {
  $("#installBanner").hidden = true;
});

async function refreshServiceStatus() {
  const statusText = $("#statusText");
  const dot = document.querySelector(".status-dot");
  try {
    const response = await fetch("./api/status", {cache: "no-store"});
    if (!response.ok) throw new Error("Status unavailable");
    const status = await response.json();
    if (status.aiConfigured) {
      statusText.textContent = "সোফিয়া প্রস্তুত";
      dot.style.background = "#65d3aa";
      dot.style.boxShadow = "0 0 8px #65d3aa";
    } else {
      statusText.textContent = "AI সংযোগের জন্য API Key প্রয়োজন";
      dot.style.background = "#e5a84b";
      dot.style.boxShadow = "0 0 8px #e5a84b";
    }
  } catch {
    statusText.textContent = "সার্ভারের অবস্থা জানা যাচ্ছে না";
    dot.style.background = "#e56b6b";
    dot.style.boxShadow = "0 0 8px #e56b6b";
  }
}

// User-specific data is loaded only after Google account verification.

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
