(() => {
  "use strict";

  const input = document.getElementById("input-text");
  const checkButton = document.getElementById("check-button");
  const againButton = document.getElementById("again-button");
  const resultPlaceholder = document.getElementById("result-placeholder");
  const resultContent = document.getElementById("result-content");
  const correctedText = document.getElementById("corrected-text");
  const changesList = document.getElementById("changes-list");
  const resultStatus = document.getElementById("result-status");
  const toast = document.getElementById("toast");
  const sampleText = "Definately check your grammer before sending the email. Writing well take practice.";
  let latestText = "";
  let toastTimer;

  const spellingCorrections = new Map([
    ["definately", "definitely"], ["grammer", "grammar"], ["recieve", "receive"],
    ["seperate", "separate"], ["occured", "occurred"], ["untill", "until"],
    ["wich", "which"], ["teh", "the"], ["adress", "address"],
    ["becuase", "because"], ["thier", "their"], ["alot", "a lot"],
    ["wierd", "weird"], ["begining", "beginning"], ["accomodate", "accommodate"],
    ["enviroment", "environment"], ["goverment", "government"], ["tomorow", "tomorrow"],
    ["writting", "writing"], ["freind", "friend"], ["beleive", "believe"],
    ["improvment", "improvement"], ["langauge", "language"], ["thier", "their"]
  ]);
  const britishSpellings = new Map([
    ["color", "colour"], ["favorite", "favourite"], ["flavor", "flavour"],
    ["honor", "honour"], ["organize", "organise"], ["realize", "realise"],
    ["center", "centre"], ["theater", "theatre"], ["traveling", "travelling"],
    ["canceled", "cancelled"]
  ]);
  const americanSpellings = new Map(Array.from(britishSpellings, ([american, british]) => [british, american]));
  const grammarCorrections = [
    { pattern: /\b(it|that|there|this|he|she) don't\b/gi, replace: "$1 doesn't", label: "don't", fixed: "doesn't", note: "Subject and verb agree." },
    { pattern: /\b(he|she|it) have\b/gi, replace: "$1 has", label: "have", fixed: "has", note: "Matched the verb to its subject." },
    { pattern: /\b(he|she|it) are\b/gi, replace: "$1 is", label: "are", fixed: "is", note: "Matched the verb to its subject." },
    { pattern: /\b(we|they|you) is\b/gi, replace: "$1 are", label: "is", fixed: "are", note: "Matched the verb to its subject." },
    { pattern: /\byour welcome\b/gi, replace: "you're welcome", label: "your", fixed: "you're", note: "Used the correct form of 'you are'." },
    { pattern: /\b(he|she|it) take practice\b/gi, replace: "$1 takes practice", label: "take", fixed: "takes", note: "Matched the verb to its subject." },
    { pattern: /\b(writing well) take practice\b/gi, replace: "$1 takes practice", label: "take", fixed: "takes", note: "Matched the verb to its subject." },
    { pattern: /\b(he|she|it) work hard\b/gi, replace: "$1 works hard", label: "work", fixed: "works", note: "Matched the verb to its subject." },
    { pattern: /\b(he|she|it) need\b/gi, replace: "$1 needs", label: "need", fixed: "needs", note: "Matched the verb to its subject." },
    { pattern: /\b(he|she|it) want\b/gi, replace: "$1 wants", label: "want", fixed: "wants", note: "Matched the verb to its subject." }
  ];

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("visible"), 2600);
  }

  function countWords(text) {
    const matches = text.trim().match(/\S+/g);
    return matches ? matches.length : 0;
  }

  function keepCase(original, replacement) {
    if (original.toUpperCase() === original) return replacement.toUpperCase();
    if (original[0] === original[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1);
    return replacement;
  }

  function correctSpelling(text, changes, language) {
    let regionalSpellings = language === "en-gb" ? britishSpellings : americanSpellings;
    if (language === "auto") {
      regionalSpellings = /\b(colour|favourite|flavour|honour|organise|realise|centre|theatre)\b/i.test(text)
        ? britishSpellings
        : americanSpellings;
    }
    return text.replace(/\b[\p{L}']+\b/gu, (word) => {
      const lower = word.toLowerCase();
      const replacement = spellingCorrections.get(lower) || regionalSpellings.get(lower);
      if (!replacement) return word;
      const fixed = keepCase(word, replacement);
      changes.push({ before: word, after: fixed, note: "Corrected the spelling." });
      return fixed;
    });
  }

  function correctGrammar(text, changes) {
    return grammarCorrections.reduce((result, correction) => {
      return result.replace(correction.pattern, (match, subject) => {
        const fixed = correction.replace.replace("$1", subject || "");
        const changedWord = match.match(new RegExp(`\\b${correction.label}\\b`, "i"));
        const before = changedWord ? changedWord[0] : match;
        const after = keepCase(before, correction.fixed);
        changes.push({ before, after, note: correction.note });
        return fixed;
      });
    }, text);
  }

  function polish(text, mode, language) {
    const changes = [];
    let result = text;
    if (mode !== "grammar") result = correctSpelling(result, changes, language);
    if (mode !== "spelling") result = correctGrammar(result, changes);
    result = result.replace(/([.!?])([A-Za-z])/g, "$1 $2");
    result = result.replace(/ {2,}/g, " ");
    result = result.replace(/(^|[.!?]\s+)([a-z])/g, (match, prefix, letter) => prefix + letter.toUpperCase());
    result = result.trim();
    if (result && !/[.!?]$/.test(result)) result += ".";
    return { result, changes };
  }

  function renderResult(text, changes) {
    latestText = text;
    resultPlaceholder.hidden = true;
    resultContent.hidden = false;
    correctedText.textContent = text;
    const count = changes.length;
    resultStatus.textContent = count ? `${count} ${count === 1 ? "little fix" : "little fixes"} made` : "Looking good as it is";
    resultStatus.classList.toggle("has-changes", count > 0);
    document.getElementById("result-word-count").textContent = `${countWords(text)} words`;
    document.getElementById("change-count").textContent = String(count);
    changesList.replaceChildren();

    if (!count) {
      const item = document.createElement("li");
      item.className = "no-changes";
      item.textContent = "No spelling or grammar fixes needed. Nice work!";
      changesList.append(item);
    } else {
      changes.forEach((change) => {
        const item = document.createElement("li");
        const before = document.createElement("span");
        before.className = "change-before";
        before.textContent = change.before;
        const arrow = document.createElement("span");
        arrow.textContent = "→";
        const after = document.createElement("span");
        after.className = "change-after";
        after.textContent = change.after;
        const note = document.createElement("span");
        note.textContent = ` ${change.note}`;
        item.append(before, arrow, after, note);
        changesList.append(item);
      });
    }
    againButton.disabled = false;
    document.getElementById("result-hint").textContent = count ? "Your draft, with the little things fixed." : "All clear. You’re good to go.";
  }

  function checkText() {
    const text = input.value.trim();
    if (!text) {
      input.focus();
      showToast("Add a little text first, and I’ll take a look.");
      return;
    }
    checkButton.disabled = true;
    checkButton.querySelector(".button-label").textContent = "Checking your writing...";
    window.setTimeout(() => {
      const { result, changes } = polish(
        text,
        document.getElementById("check-type").value,
        document.getElementById("language").value
      );
      renderResult(result, changes);
      let savedToHistory = false;
      let historyError = "";
      try {
        savedToHistory = typeof window.polishStoreHistory === "function"
          && window.polishStoreHistory(text, result, changes);
      } catch (error) {
        historyError = error.message;
      }
      checkButton.disabled = false;
      checkButton.querySelector(".button-label").textContent = "Check my writing";
      const completion = changes.length
        ? `Done — ${changes.length} ${changes.length === 1 ? "fix" : "fixes"} ready to review.`
        : "All clear — your writing looks good.";
      showToast(historyError
        ? `${completion} History could not be saved: ${historyError}`
        : savedToHistory ? `${completion} Saved to your history.` : completion);
    }, 350);
  }

  function restoreHistoryEntry() {
    const historyId = new URLSearchParams(window.location.search).get("history");
    if (!historyId || typeof window.polishGetHistoryEntry !== "function") return;
    try {
      const entry = window.polishGetHistoryEntry(historyId);
      if (!entry) {
        showToast("That saved check is no longer available.");
        return;
      }
      input.value = entry.original;
      input.dispatchEvent(new Event("input"));
      renderResult(entry.corrected, Array.isArray(entry.changes) ? entry.changes : []);
      showToast("Saved check loaded.");
    } catch (error) {
      showToast(`Could not load saved check: ${error.message}`);
    }
  }

  function copyText(text) {
    if (!text) {
      showToast("Check some text first, then you can copy it.");
      return;
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => showToast("Copied to your clipboard.")).catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const temporary = document.createElement("textarea");
    temporary.value = text;
    temporary.setAttribute("readonly", "");
    temporary.style.position = "fixed";
    temporary.style.opacity = "0";
    document.body.append(temporary);
    temporary.select();
    const copied = document.execCommand("copy");
    temporary.remove();
    showToast(copied ? "Copied to your clipboard." : "Could not copy automatically. Please select and copy the text.");
  }

  input.addEventListener("input", () => {
    document.getElementById("word-count").textContent = `${input.value.length.toLocaleString()} / 10,000 characters`;
  });
  document.getElementById("sample-button").addEventListener("click", () => {
    input.value = sampleText;
    input.dispatchEvent(new Event("input"));
    input.focus();
    showToast("Sample loaded. Give it a check!");
  });
  document.getElementById("clear-button").addEventListener("click", () => {
    input.value = "";
    input.dispatchEvent(new Event("input"));
    resultContent.hidden = true;
    resultPlaceholder.hidden = false;
    latestText = "";
    againButton.disabled = true;
    document.getElementById("result-hint").textContent = "A fresh start is one click away.";
    input.focus();
    showToast("Draft cleared.");
  });
  checkButton.addEventListener("click", checkText);
  againButton.addEventListener("click", checkText);
  document.getElementById("copy-button").addEventListener("click", () => copyText(latestText));
  document.getElementById("download-button").addEventListener("click", () => {
    if (!latestText) {
      showToast("Check some text first, then you can download it.");
      return;
    }
    const file = new Blob([latestText], { type: "text/plain;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "polished-writing.txt";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    showToast("Your polished text has been downloaded.");
  });
  document.getElementById("share-button").addEventListener("click", async () => {
    if (!latestText) {
      showToast("Check some text first, then you can share it.");
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: "My polished writing", text: latestText });
      } catch (error) {
        if (error.name !== "AbortError") showToast("Sharing isn’t available right now.");
      }
    } else {
      copyText(latestText);
    }
  });
  input.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") checkText();
  });
  restoreHistoryEntry();
})();
