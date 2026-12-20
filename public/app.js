const messagesEl = document.querySelector("#messages");
const chatForm = document.querySelector("#chatForm");
const input = document.querySelector("#messageInput");
const sendButton = document.querySelector("#sendButton");
const micButton = document.querySelector("#micButton");
const settingsButton = document.querySelector("#settingsButton");
const installButton = document.querySelector("#installButton");
const settingsDialog = document.querySelector("#settingsDialog");
const voiceToggle = document.querySelector("#voiceToggle");
const voiceRate = document.querySelector("#voiceRate");
const voiceSelect = document.querySelector("#voiceSelect");
const voiceAvailability = document.querySelector("#voiceAvailability");
const languageSelect = document.querySelector("#languageSelect");
const wakeButton = document.querySelector("#wakeButton");
const wakeStatus = document.querySelector("#wakeStatus");
const imageInput = document.querySelector("#imageInput");
const attachButton = document.querySelector("#attachButton");
const shareButton = document.querySelector("#shareButton");
const attachmentStatus = document.querySelector("#attachmentStatus");
const systemStatus = document.querySelector(".status-card");
const googleStatus = document.querySelector("#googleStatus");
const googleConnect = document.querySelector("#googleConnect");
const googleSetupHint = document.querySelector("#googleSetupHint");
const gmailForm = document.querySelector("#gmailForm");
const calendarForm = document.querySelector("#calendarForm");
const googleDisconnect = document.querySelector("#googleDisconnect");
const settingsDone = document.querySelector("#settingsDone");
const appBase = new URL("./", window.location.href);
const appUrl = path => new URL(path.replace(/^\/+/, ""), appBase).toString();
const HISTORY_KEY = "jarvis-chat-history-v1";

function loadHistory() {
  try {
    const stored = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    return Array.isArray(stored)
      ? stored.filter(item => item && typeof item.id === "string" && Array.isArray(item.messages))
      : [];
  } catch {
    return [];
  }
}

let conversations = loadHistory();
let activeConversationId = "";
let conversation = [];
let listening = false;
let attachedMedia = null;
let wakeMode = false;
let waitingForWakeCommand = false;
let assistantSpeaking = false;
let requestPending = false;
let googleCsrfToken = "";
let startWakeRecognition = () => {};
let stopWakeRecognition = () => {};
let availableVoices = [];
let installPrompt = null;
const savedVoice = localStorage.getItem("jarvis-speech-voice") || "auto-male";
const savedLanguage = localStorage.getItem("jarvis-language");
if (savedLanguage === "te-IN" || savedLanguage === "en-US") {
  languageSelect.value = savedLanguage;
}

languageSelect.addEventListener("change", () => {
  localStorage.setItem("jarvis-language", languageSelect.value);
  populateSpeechVoices();
  if (wakeMode && listening) {
    stopWakeRecognition();
    window.setTimeout(startWakeRecognition, 250);
  }
  wakeStatus.textContent = languageSelect.value === "te-IN"
    ? "Telugu selected. Telugu speech services must be available on this device."
    : "English selected.";
});

function populateSpeechVoices() {
  if (!("speechSynthesis" in window)) return;
  const selected = localStorage.getItem("jarvis-speech-voice") || "auto-male";
  availableVoices = window.speechSynthesis.getVoices();
  const languagePrefix = languageSelect.value.split("-")[0].toLowerCase();
  const matchingVoices = availableVoices.filter(voice =>
    voice.lang.toLowerCase().startsWith(languagePrefix)
  );
  voiceSelect.replaceChildren(new Option("Prefer a male-sounding voice (if installed)", "auto-male"));
  for (const voice of matchingVoices) {
    const option = new Option(`${voice.name} (${voice.lang})`, `${voice.lang}::${voice.name}`);
    voiceSelect.add(option);
  }
  voiceSelect.value = matchingVoices.some(voice => `${voice.lang}::${voice.name}` === selected)
    ? selected
    : "auto-male";
  if (matchingVoices.length === 0) {
    voiceAvailability.textContent = `No ${languageSelect.value} speech voice is listed on this device. Install a Telugu voice in your phone/browser speech settings; the system default may be used meanwhile.`;
  } else {
    voiceAvailability.textContent = voiceSelect.value === "auto-male"
      ? "JARVIS prefers a male-labeled voice when your device provides one; otherwise it uses the best available voice for this language."
      : "Using the selected voice installed on this device.";
  }
}

voiceSelect.addEventListener("change", () => {
  localStorage.setItem("jarvis-speech-voice", voiceSelect.value);
  populateSpeechVoices();
});

if ("speechSynthesis" in window) {
  populateSpeechVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", populateSpeechVoices);
  window.speechSynthesis.onvoiceschanged = populateSpeechVoices;
}

function removeWelcome() {
  const welcome = messagesEl.querySelector(".welcome");
  if (welcome) welcome.remove();
}

function updateConnectivity() {
  const online = navigator.onLine;
  const title = systemStatus.querySelector("strong");
  const detail = systemStatus.querySelector("small");
  title.textContent = online ? "Systems online" : "Offline mode";
  detail.textContent = online
    ? "AI needs server connection"
    : "Basic commands still available";
  systemStatus.classList.toggle("offline", !online);
}

window.addEventListener("online", updateConnectivity);
window.addEventListener("offline", updateConnectivity);
updateConnectivity();

function createConversationId() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function saveConversation() {
  let current = conversations.find(item => item.id === activeConversationId);
  if (!current) {
    current = {
      id: activeConversationId,
      title: conversation.find(message => message.role === "user")?.content.slice(0, 42) || "New chat",
      messages: [],
      updatedAt: Date.now()
    };
    conversations.unshift(current);
  }
  current.messages = conversation;
  current.title = conversation.find(message => message.role === "user")?.content.slice(0, 42) || current.title;
  current.updatedAt = Date.now();
  conversations = conversations
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 30);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(conversations));
  } catch {
    wakeStatus.textContent = "Could not save chat history on this device.";
  }
  renderHistory();
}

function renderHistory() {
  const historyList = document.querySelector("#historyList");
  historyList.replaceChildren();
  for (const item of conversations) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `history-item${item.id === activeConversationId ? " active" : ""}`;
    button.textContent = item.title || "New chat";
    button.title = button.textContent;
    button.addEventListener("click", () => openConversation(item.id));
    historyList.appendChild(button);
  }
}

function renderConversation() {
  messagesEl.replaceChildren();
  if (conversation.length === 0) {
    messagesEl.innerHTML = `
      <div class="welcome">
        <div class="orb" aria-label="JARVIS is ready">
          <div class="orb-core"></div><div class="orb-ring ring-one"></div><div class="orb-ring ring-two"></div>
        </div>
        <p class="welcome-kicker">JARVIS AI</p>
        <h2>What can I help with?</h2>
        <p class="welcome-copy">Ask a question or start with a suggestion.</p>
        <p class="platform-note">AI answers require a configured online AI server.</p>
        <div class="suggestions">
          <button data-prompt="Help me plan my day">Plan my day</button>
          <button data-prompt="Explain a complex topic simply">Explain a topic</button>
          <button data-prompt="Give me ideas for a personal project">Brainstorm</button>
        </div>
      </div>`;
    messagesEl.querySelectorAll("[data-prompt]").forEach(button => {
      button.addEventListener("click", () => sendMessage(button.dataset.prompt));
    });
    return;
  }
  for (const message of conversation) addMessage(message.role, message.content);
}

function openConversation(id) {
  const selected = conversations.find(item => item.id === id);
  if (!selected) return;
  activeConversationId = selected.id;
  conversation = selected.messages;
  renderConversation();
  renderHistory();
}

function isInstalledApp() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

if (isInstalledApp()) installButton.hidden = true;

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});

window.addEventListener("appinstalled", () => {
  installPrompt = null;
  installButton.hidden = true;
  wakeStatus.textContent = "JARVIS has been added to your home screen.";
});

installButton.addEventListener("click", async () => {
  if (installPrompt) {
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    installPrompt = null;
    if (choice.outcome === "accepted") installButton.hidden = true;
    return;
  }
  const isAppleMobile = /iphone|ipad|ipod/i.test(navigator.userAgent);
  wakeStatus.textContent = isAppleMobile
    ? "To install: tap Share in Safari, then Add to Home Screen."
    : "To install: open your browser menu and tap Install app or Add to Home screen.";
});

function addMessage(role, content) {
  removeWelcome();
  const message = document.createElement("div");
  message.className = `message ${role}`;
  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.textContent = content;
  message.appendChild(bubble);
  if (role === "assistant") {
    const shareReply = document.createElement("button");
    shareReply.type = "button";
    shareReply.className = "reply-share";
    shareReply.textContent = attachedMedia ? "Share caption + media" : "Share";
    shareReply.addEventListener("click", () => shareContent(content, attachedMedia));
    message.appendChild(shareReply);
  }
  messagesEl.appendChild(message);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return bubble;
}

async function shareContent(text, media = null) {
  const payload = { title: "JARVIS", text: text || "Shared from JARVIS" };
  if (media) payload.files = [media];

  if (navigator.share) {
    if (media && navigator.canShare && !navigator.canShare({ files: [media] })) {
      addMessage("assistant", "This browser cannot share that media file. Try a supported photo or video format.");
      return;
    }
    try {
      await navigator.share(payload);
    } catch (error) {
      if (error.name !== "AbortError") addMessage("assistant", `Sharing failed: ${error.message}`);
    }
    return;
  }

  if (!media && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      addMessage("assistant", "Copied to clipboard. Open the app you want and paste it into your message.");
    } catch (error) {
      addMessage("assistant", `Could not copy the text: ${error.message}`);
    }
    return;
  }

  addMessage("assistant", "Sharing is not supported in this browser. Open JARVIS on your phone in Safari or Chrome and use its Share option.");
}

async function sendMessage(text) {
  const trimmed = text.trim();
  if (!trimmed) return;

  addMessage("user", trimmed);
  conversation.push({ role: "user", content: trimmed });
  saveConversation();
  input.value = "";
  input.style.height = "56px";
  sendButton.disabled = true;
  requestPending = true;
  stopRecognition();

  const responseBubble = addMessage("assistant", "Thinking...");
  try {
    if (!navigator.onLine) {
      const reply = offlineReply(trimmed, languageSelect.value);
      responseBubble.textContent = reply;
      conversation.push({ role: "assistant", content: reply });
      saveConversation();
      if (voiceToggle.value === "on" || wakeMode) speak(reply);
      return;
    }
    const response = await fetch(appUrl("api/chat"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: conversation, language: languageSelect.value })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "The JARVIS AI server is not available for this install.");
    responseBubble.textContent = data.content;
    conversation.push({ role: "assistant", content: data.content });
    saveConversation();
    if (voiceToggle.value === "on" || wakeMode) speak(data.content);
  } catch (error) {
    const errorMessage = `I couldn't connect. ${error.message}`;
    responseBubble.textContent = errorMessage;
    if (wakeMode || voiceToggle.value === "on") {
      wakeStatus.textContent = error.message;
      speak(errorMessage);
    }
  } finally {
    sendButton.disabled = false;
    requestPending = false;
    messagesEl.scrollTop = messagesEl.scrollHeight;
    input.focus();
    if (wakeMode && !assistantSpeaking) startRecognition();
  }
}

function offlineReply(message, language) {
  const normalized = message.toLocaleLowerCase(language);
  const now = new Date();
  if (/\b(time|what time)\b|సమయం|టైమ్/.test(normalized)) {
    return language === "te-IN"
      ? `ఇప్పుడు సమయం ${new Intl.DateTimeFormat("te-IN", { hour: "numeric", minute: "2-digit" }).format(now)}.`
      : `It is ${new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(now)}.`;
  }
  if (/\b(date|today|what day)\b|తేదీ|ఈరోజు/.test(normalized)) {
    return language === "te-IN"
      ? `ఈ రోజు ${new Intl.DateTimeFormat("te-IN", { dateStyle: "full" }).format(now)}.`
      : `Today is ${new Intl.DateTimeFormat("en-US", { dateStyle: "full" }).format(now)}.`;
  }
  if (/\b(help|what can you do)\b|సహాయం|ఏం చేయగలవు/.test(normalized)) {
    return language === "te-IN"
      ? "ఇంటర్నెట్ లేకుండా సమయం, తేదీ చెప్పగలను. యాప్‌లోని ప్రాథమిక కమాండ్లు కూడా అందుబాటులో ఉంటాయి. సాధారణ AI సంభాషణకు ఇంటర్నెట్ అవసరం."
      : "Offline, I can tell you the time and date. Basic app commands may still work; general AI chat needs internet.";
  }
  return language === "te-IN"
    ? "ఇంటర్నెట్ లేదు. సాధారణ AI సమాధానాల కోసం మళ్లీ కనెక్ట్ అవ్వండి. ప్రస్తుతం సమయం, తేదీ వంటి ప్రాథమిక విషయాల్లో సహాయం చేయగలను."
    : "You are offline. Reconnect for AI answers. I can still help with basic things like the time and date.";
}

function speak(text, onDone = null) {
  if (!("speechSynthesis" in window)) {
    wakeStatus.textContent = "Speech output is not supported by this browser.";
    onDone?.();
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = Number(voiceRate.value);
  utterance.lang = languageSelect.value;
  const matchingVoices = availableVoices.filter(candidate =>
    candidate.lang.toLowerCase().startsWith(languageSelect.value.split("-")[0].toLowerCase())
  );
  const selectedVoice = voiceSelect.value === "auto-male"
    ? matchingVoices.find(candidate => /\b(male|man|masculine|onyx|david|daniel|alex|guy|aaron|james|tom|mark|ravi)\b/i.test(candidate.name))
      || matchingVoices.find(candidate => candidate.default)
      || matchingVoices[0]
    : availableVoices.find(candidate => `${candidate.lang}::${candidate.name}` === voiceSelect.value);
  if (selectedVoice) utterance.voice = selectedVoice;
  else if (voiceSelect.value === "auto-male") {
    voiceAvailability.textContent = `No installed ${languageSelect.value} voice was found. Using the device default; install a male Telugu voice for the requested sound.`;
  }
  assistantSpeaking = true;
  utterance.onend = () => {
    assistantSpeaking = false;
    onDone?.();
    if (wakeMode && !requestPending) startRecognition();
  };
  utterance.onerror = () => {
    assistantSpeaking = false;
    onDone?.();
    if (wakeMode && !requestPending) startRecognition();
  };
  window.speechSynthesis.speak(utterance);
}

chatForm.addEventListener("submit", event => {
  event.preventDefault();
  sendMessage(input.value);
});

input.addEventListener("input", () => {
  input.style.height = "56px";
  input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
});

input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

document.querySelectorAll("[data-prompt]").forEach(button => {
  button.addEventListener("click", () => sendMessage(button.dataset.prompt));
});

attachButton.addEventListener("click", () => imageInput.click());

imageInput.addEventListener("change", () => {
  const file = imageInput.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
    attachmentStatus.textContent = "Choose a photo or video file.";
    imageInput.value = "";
    return;
  }
  attachedMedia = file;
  attachmentStatus.textContent = `Media ready to share: ${file.name}. Add a caption in the message box.`;
});

shareButton.addEventListener("click", () => {
  const text = input.value.trim();
  if (!text && !attachedMedia) {
    attachmentStatus.textContent = "Type a caption or attach a photo/video to share.";
    return;
  }
  shareContent(text, attachedMedia);
});

document.querySelector("#newChatButton").addEventListener("click", () => {
  activeConversationId = createConversationId();
  conversation = [];
  renderConversation();
  renderHistory();
});

activeConversationId = conversations[0]?.id || createConversationId();
conversation = conversations.find(item => item.id === activeConversationId)?.messages || [];
renderConversation();
renderHistory();

settingsButton.addEventListener("click", () => settingsDialog.showModal());
settingsDialog.querySelector(".dialog-close").addEventListener("click", () => settingsDialog.close());
settingsDone.addEventListener("click", () => settingsDialog.close());

async function refreshGoogleStatus() {
  try {
    const response = await fetch(appUrl("api/google/status"));
    const status = await response.json();
    if (!response.ok) throw new Error(status.error || "Google connections need a configured JARVIS server.");
    googleCsrfToken = status.csrfToken || "";
    if (!status.configured) {
      googleStatus.textContent = "Google OAuth is not configured on this server.";
      googleConnect.hidden = false;
      googleConnect.disabled = true;
      googleSetupHint.textContent = "The server owner must add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI to its .env file before you can connect.";
      gmailForm.hidden = true;
      calendarForm.hidden = true;
      googleDisconnect.hidden = true;
      return;
    }
    googleConnect.hidden = status.connected;
    googleConnect.disabled = false;
    googleSetupHint.textContent = "";
    gmailForm.hidden = !status.connected;
    calendarForm.hidden = !status.connected;
    googleDisconnect.hidden = !status.connected;
    googleStatus.textContent = status.connected
      ? "Google account connected. Email sends and events are submitted to Google."
      : "Not connected. Connect your Google account to continue.";
  } catch (error) {
    googleStatus.textContent = `Could not check Google connection: ${error.message}`;
  }
}

googleConnect.addEventListener("click", () => {
  if (!googleConnect.disabled) location.assign(appUrl("api/google/connect"));
});

async function submitGoogleAction(form, endpoint, successMessage) {
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());
  for (const key of ["start", "end"]) {
    if (payload[key]) payload[key] = new Date(payload[key]).toISOString();
  }
  try {
    const response = await fetch(appUrl(endpoint), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Jarvis-CSRF": googleCsrfToken
      },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Google request failed.");
    googleStatus.textContent = successMessage;
    form.reset();
  } catch (error) {
    googleStatus.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
}

gmailForm.addEventListener("submit", event => {
  event.preventDefault();
  submitGoogleAction(gmailForm, "/api/google/email", "Email sent through Gmail.");
});

calendarForm.addEventListener("submit", event => {
  event.preventDefault();
  submitGoogleAction(calendarForm, "/api/google/event", "Event added to Google Calendar.");
});

googleDisconnect.addEventListener("click", async () => {
  try {
    const response = await fetch(appUrl("api/google/disconnect"), {
      method: "POST",
      headers: { "X-Jarvis-CSRF": googleCsrfToken }
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not disconnect Google.");
    await refreshGoogleStatus();
  } catch (error) {
    googleStatus.textContent = error.message;
  }
});

if (new URLSearchParams(location.search).has("google_connected")) {
  settingsDialog.showModal();
  history.replaceState(null, "", location.pathname);
}
if (new URLSearchParams(location.search).has("google_error")) {
  settingsDialog.showModal();
  googleStatus.textContent = "Google connection failed. Check OAuth settings and try again.";
  history.replaceState(null, "", location.pathname);
}
refreshGoogleStatus();

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

if (SpeechRecognition) {
  const recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = false;
  recognition.lang = languageSelect.value;

  recognition.addEventListener("start", () => {
    listening = true;
    micButton.classList.add("listening");
    micButton.setAttribute("aria-label", "Stop voice input");
    if (wakeMode) {
      wakeStatus.textContent = waitingForWakeCommand
        ? "Listening for your request"
        : "Listening for “Hey Jarvis”";
    }
  });

  recognition.addEventListener("end", () => {
    listening = false;
    micButton.classList.remove("listening");
    micButton.setAttribute("aria-label", "Start voice input");
    if (wakeMode && !assistantSpeaking && !requestPending) {
      window.setTimeout(startRecognition, 500);
    }
  });

  recognition.addEventListener("result", event => {
    const spoken = event.results[event.resultIndex]?.[0]?.transcript?.trim();
    if (!spoken) return;

    if (!wakeMode) {
      input.value = `${input.value} ${spoken}`.trim();
      return;
    }

    if (waitingForWakeCommand) {
      waitingForWakeCommand = false;
      wakeStatus.textContent = "Processing your request";
      handleVoiceCommand(spoken);
      return;
    }

    const wakeMatch = spoken.match(/\b(?:hey[\s,]+)?jarvis\b[\s,.:;!?-]*(.*)/i);
    if (!wakeMatch) return;
    const command = wakeMatch[1].trim();
    if (command) {
      handleVoiceCommand(command);
    } else {
      waitingForWakeCommand = true;
      wakeStatus.textContent = "I’m listening";
      stopRecognition();
      speak("Yes?");
    }
  });

  function handleVoiceCommand(command) {
    const openMatch = command.match(/^(?:please\s+)?(?:open|launch|start)\s+(instagram|insta|youtube|you\s+tube|yt)\b/i);
    if (openMatch) {
      const app = /^(?:insta|instagram)$/i.test(openMatch[1]) ? "Instagram" : "YouTube";
      wakeStatus.textContent = `Opening ${app}`;
      const appUrl = app === "Instagram" ? "https://www.instagram.com/" : "https://www.youtube.com/";
      window.location.assign(appUrl);
      return;
    }
    wakeStatus.textContent = "Processing your request";
    sendMessage(command);
  }

  recognition.addEventListener("error", event => {
    listening = false;
    micButton.classList.remove("listening");
    if (event.error !== "aborted" && event.error !== "no-speech") {
      wakeStatus.textContent = `Voice recognition error: ${event.error}`;
    }
  });

  micButton.addEventListener("click", () => {
    if (wakeMode) {
      setWakeMode(false);
      return;
    }
    if (listening) recognition.stop();
    else {
      try {
        recognition.start();
      } catch {
        wakeStatus.textContent = "Voice recognition is already starting";
      }
    }
  });

  function startRecognition() {
    if (!wakeMode || listening || assistantSpeaking || requestPending) return;
    try {
      recognition.lang = languageSelect.value;
      recognition.start();
    } catch (error) {
      wakeStatus.textContent = "Could not start listening. Tap wake mode to retry.";
    }
  }

  function stopRecognition() {
    if (!listening) return;
    try {
      recognition.stop();
    } catch {
      listening = false;
    }
  }

  startWakeRecognition = startRecognition;
  stopWakeRecognition = stopRecognition;

  function setWakeMode(enabled) {
    wakeMode = enabled;
    waitingForWakeCommand = false;
    wakeButton.setAttribute("aria-pressed", String(enabled));
    wakeButton.classList.toggle("active", enabled);
    wakeButton.textContent = enabled ? "Wake mode on" : "Enable wake mode";
    micButton.disabled = enabled;
    wakeStatus.textContent = enabled
      ? "Anyone nearby may trigger web wake mode; voice identity is not verified. Keep this page open."
      : "Wake mode is off";
    if (enabled) startRecognition();
    else stopRecognition();
  }

  wakeButton.addEventListener("click", () => setWakeMode(!wakeMode));
} else {
  wakeButton.disabled = true;
  wakeButton.title = "Speech recognition is not supported in this browser";
  wakeStatus.textContent = "Wake mode is not supported by this browser. Try Chrome on Android.";
  micButton.addEventListener("click", () => {
    addMessage("assistant", "Voice recognition is not supported by this browser. Try Chrome or Edge.");
  });
}

micButton.addEventListener("keydown", event => {
  if (event.key === "Escape" && listening) {
    micButton.click();
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(appUrl("sw.js")).catch(() => {});
  });
}
