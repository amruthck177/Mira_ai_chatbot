const form = document.querySelector("#chat-form");
const input = document.querySelector("#message-input");
const messageList = document.querySelector("#message-list");
const welcome = document.querySelector("#welcome");
const sendButton = document.querySelector("#send-button");
const charCount = document.querySelector("#char-count");
const toast = document.querySelector("#toast");
const sidebar = document.querySelector("#sidebar");
const scrim = document.querySelector("#mobile-scrim");
const conversation = [];
const storageKey = "mira-chat-v1";
let sending = false;
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2600);
}

function scrollToLatest() {
  messageList.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function addMessage(role, text, options = {}) {
  const row = document.createElement("article");
  row.className = `message ${role}${options.error ? " error" : ""}`;

  if (role === "assistant") {
    const avatar = document.createElement("span");
    avatar.className = "message-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = "✳";
    row.append(avatar);
  }

  const body = document.createElement("div");
  body.className = "message-body";
  if (options.typing) {
    body.innerHTML = '<p class="message-name">Mira</p><div class="typing-dots" aria-label="Mira is thinking"><span></span><span></span><span></span></div>';
    row.append(body);
    messageList.append(row);
    scrollToLatest();
    return row;
  }

  if (role === "assistant") {
    const name = document.createElement("p");
    name.className = "message-name";
    name.textContent = "Mira";
    body.append(name);
  }

  const content = document.createElement("p");
  content.className = "message-text";
  content.textContent = text;
  body.append(content);
  row.append(body);
  messageList.append(row);
  scrollToLatest();
  return row;
}

function hideWelcome() {
  welcome.hidden = true;
  document.querySelector("#history-title").textContent = conversation[0]?.text.slice(0, 30) || "A fresh start";
}

function saveConversation() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(conversation));
  } catch {
    showToast("This conversation could not be saved on this device.");
  }
}

function restoreConversation() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (!Array.isArray(saved)) return;
    for (const message of saved) {
      if (["user", "model"].includes(message.role) && typeof message.text === "string") {
        conversation.push(message);
        addMessage(message.role === "user" ? "user" : "assistant", message.text);
      }
    }
    if (conversation.length) hideWelcome();
  } catch {
    localStorage.removeItem(storageKey);
  }
}

function setSending(value) {
  sending = value;
  sendButton.disabled = value;
  input.disabled = value;
  sendButton.setAttribute("aria-label", value ? "Mira is replying" : "Send message");
}

async function sendMessage(text) {
  const prompt = text.trim();
  if (!prompt || sending) return;

  hideWelcome();
  conversation.push({ role: "user", text: prompt });
  addMessage("user", prompt);
  saveConversation();
  input.value = "";
  input.dispatchEvent(new Event("input"));
  setSending(true);
  const typing = addMessage("assistant", "", { typing: true });

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: conversation }),
    });
    const data = await response.json();
    typing.remove();
    if (!response.ok) {
      addMessage("assistant", data.error || "Something went wrong. Please try again.", { error: true });
      return;
    }
    conversation.push({ role: "model", text: data.reply });
    addMessage("assistant", data.reply);
    saveConversation();
  } catch {
    typing.remove();
    addMessage("assistant", "I couldn't reach the server. Check that Mira is running, then try again.", { error: true });
  } finally {
    setSending(false);
    input.focus();
  }
}

function newChat() {
  conversation.length = 0;
  messageList.replaceChildren();
  welcome.hidden = false;
  document.querySelector("#history-title").textContent = "A fresh start";
  localStorage.removeItem(storageKey);
  input.value = "";
  input.dispatchEvent(new Event("input"));
  closeSidebar();
  input.focus();
}

function openSidebar() {
  sidebar.classList.add("open");
  scrim.classList.add("visible");
}

function closeSidebar() {
  sidebar.classList.remove("open");
  scrim.classList.remove("visible");
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage(input.value);
});

input.addEventListener("input", () => {
  charCount.textContent = `${input.value.length} / 4000`;
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 150)}px`;
});

input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

document.querySelectorAll(".suggestion").forEach((button) => {
  button.addEventListener("click", () => sendMessage(button.dataset.prompt));
});
document.querySelector("#new-chat").addEventListener("click", newChat);
document.querySelector("#current-chat").addEventListener("click", closeSidebar);
document.querySelector("#open-sidebar").addEventListener("click", openSidebar);
document.querySelector("#close-sidebar").addEventListener("click", closeSidebar);
scrim.addEventListener("click", closeSidebar);

document.querySelector("#share-chat").addEventListener("click", async () => {
  const transcript = conversation
    .map((message) => `${message.role === "user" ? "You" : "Mira"}: ${message.text}`)
    .join("\n\n");
  if (!transcript) return showToast("Start a conversation before copying it.");
  try {
    await navigator.clipboard.writeText(transcript);
    showToast("Conversation copied to your clipboard.");
  } catch {
    showToast("Your browser couldn't access the clipboard.");
  }
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    newChat();
  }
  if (event.key === "Escape") closeSidebar();
});

fetch("/api/status")
  .then((response) => response.json())
  .then(({ ready }) => {
    const dot = document.querySelector("#status-dot");
    dot.classList.toggle("ready", ready);
    dot.setAttribute("aria-label", ready ? "AI connection ready" : "API key required");
  })
  .catch(() => {});

restoreConversation();