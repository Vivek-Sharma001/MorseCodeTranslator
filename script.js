// --- MORSE MAPS ---
const morseMap = {
    'A': '.-', 'B': '-...', 'C': '-.-.', 'D': '-..', 'E': '.', 'F': '..-.', 'G': '--.', 'H': '....',
    'I': '..', 'J': '.---', 'K': '-.-', 'L': '.-..', 'M': '--', 'N': '-.', 'O': '---', 'P': '.--.',
    'Q': '--.-', 'R': '.-.', 'S': '...', 'T': '-', 'U': '..-', 'V': '...-', 'W': '.--', 'X': '-..-',
    'Y': '-.--', 'Z': '--..',
    '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....',
    '6': '-....', '7': '--...', '8': '---..', '9': '----.',
    '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.',
    '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...', ';': '-.-.-.', '=': '-...-',
    '+': '.-.-.', '-': '-....-', '_': '..--.-', '"': '.-..-.', '$': '...-..-', '@': '.--.-.',
};

const textMap = Object.keys(morseMap).reduce((acc, key) => {
    acc[morseMap[key]] = key;
    return acc;
}, {});



// --- Firebase Configuration ---
const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT_ID.appspot.com",
    messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
    appId: "YOUR_APP_ID"
};

try {
    // Note: The 'firebase' object is available globally because it was loaded in index.html
    firebase.initializeApp(firebaseConfig);
    var db = firebase.firestore();
    var historyReady = true;
} catch (e) {
     console.warn("Firebase failed to initialize. History feature will be disabled. Error:", e.message);
     var historyReady = false;
}

const sessionId = localStorage.getItem('morse_session_id') || Math.random().toString(36).substring(2, 15);
localStorage.setItem('morse_session_id', sessionId);

const historyRef = historyReady ? db.collection('users').doc(sessionId).collection('history') : null;


// --- Core Translation Logic ---

function textToMorse(text) {
    return text.toUpperCase().split('').map(char => {
        if (char === ' ') {
            return '/';
        }
        return morseMap[char] || '';
    }).filter(code => code !== '').join(' ');
}

function morseToText(morse) {
    const cleanMorse = morse.trim().replace(/\s{2,}/g, ' ').toUpperCase();
    const letters = cleanMorse.split(' ');

    return letters.map(code => {
        if (code === '/') {
            return ' ';
        }
        return textMap[code] || '?';
    }).join('');
}

function calculateWPM(morseCode) {
    if (!morseCode) return 0;
    
    let totalDotTimes = 0;
    const normalizedCode = morseCode.trim().replace(/\s{2,}/g, ' ').toUpperCase();
    const words = normalizedCode.split('/');

    for (const word of words) {
        if (word.trim() === '') continue;

        const letters = word.trim().split(' ');
        
        for (let i = 0; i < letters.length; i++) {
            const letter = letters[i];
            if (letter.trim() === '') continue;

            for (let j = 0; j < letter.length; j++) {
                totalDotTimes += (letter[j] === '-') ? 3 : 1;
                if (j < letter.length - 1) {
                    totalDotTimes += 1;
                }
            }

            if (i < letters.length - 1) {
                totalDotTimes += 3;
            }
        }
        totalDotTimes += 7;
    }

    const totalCharacters = morseCode.replace(/[\.\-]/g, '').length;
    if (totalCharacters === 0) return 0;

    const T_dot = 0.024;
    const totalTimeSeconds = totalDotTimes * T_dot;
    const equivalentWPM = (totalCharacters / 5) * (60 / totalTimeSeconds);

    return Math.round(equivalentWPM);
}

function translateText() {
    const inputElement = document.getElementById('translator-input');
    const outputElement = document.getElementById('translator-output');
    const wpmDisplay = document.getElementById('wpm-display');
    const originalText = inputElement.value.trim();

    if (originalText === '') {
        outputElement.textContent = '';
        wpmDisplay.textContent = '';
        return;
    }

    const isMorse = /^[\.\-/\s]*$/.test(originalText);

    let translatedText;
    let morseForWPM;
    let actualMorse;
    let actualText;

    if (isMorse) {
        translatedText = morseToText(originalText);
        outputElement.textContent = translatedText;
        morseForWPM = originalText;
        actualMorse = originalText;
        actualText = translatedText;
    } else {
        translatedText = textToMorse(originalText);
        outputElement.textContent = translatedText;
        morseForWPM = translatedText;
        actualText = originalText;
        actualMorse = translatedText;
    }

    const wpm = calculateWPM(morseForWPM);
    if (wpm > 0) {
         wpmDisplay.textContent = `Equivalent Speed: ${wpm} WPM (at 20 WPM Dot Timing)`;
    } else {
         wpmDisplay.textContent = '';
    }

    if (historyReady) {
        saveTranslation(actualText, actualMorse);
    }
}

// --- Handle Enter Key in Translator ---
function handleTranslatorKey(event) {
    if (event.key === 'Enter') {
        event.preventDefault(); 
        translateText();
    }
}

// --- Database History Functions ---

function saveTranslation(text, morse) {
    if (!historyReady || text.length < 2) return; 

    historyRef.add({
        original_text: text, 
        translated_morse: morse, 
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    })
    .then(() => {
        // Keep history limit to 10 entries
        historyRef.orderBy('timestamp').limit(1).get().then(snapshot => {
            if (snapshot.size > 10) {
                snapshot.docs[0].ref.delete();
            }
        });
    })
    .catch(error => {
        console.error("Error writing document: ", error);
    });
}

function usePastTranslation(originalText) {
    const inputElement = document.getElementById('translator-input');
    inputElement.value = originalText;
    translateText();
    setView('translator'); 
}

function addToHistoryList(translation) {
    const historyList = document.getElementById('history-list');
    
    const date = translation.timestamp ? translation.timestamp.toDate() : new Date();
    const timeString = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    const item = document.createElement('div');
    item.className = 'bg-background-light p-3 rounded-lg border border-primary/20 flex justify-between items-start shadow-md';
    
    item.innerHTML = `
        <div class="flex-1 text-left pr-4">
            <p class="text-sm font-medium text-text-dark">
                <span class="text-primary-dark">Original:</span> ${translation.original_text}
            </p>
            <p class="text-xs font-mono text-secondary mt-1 break-words">
                <span class="text-primary-dark">Morse:</span> ${translation.translated_morse}
            </p>
        </div>
        <div class="flex flex-col items-end flex-shrink-0 space-y-2">
             <span class="text-xs text-text-gray">${timeString}</span>
             <button onclick="usePastTranslation('${translation.original_text.replace(/'/g, "\\'")}')" 
                class="px-3 py-1 bg-primary text-white text-xs rounded-full hover:bg-primary-dark transition duration-150 shadow-sm">
                Use Again
            </button>
        </div>
    `;
    historyList.prepend(item);
}

function loadHistory() {
    const historyList = document.getElementById('history-list');

    if (!historyReady) {
         historyList.innerHTML = '<p class="text-red-500">History disabled: Please set up your Firebase project credentials in the code.</p>';
         return;
    }
    
    historyRef.orderBy('timestamp', 'desc').limit(10).onSnapshot(snapshot => {
        historyList.innerHTML = '';
        
        if (snapshot.empty) {
            historyList.innerHTML = '<p class="text-text-gray">No history yet. Start translating!</p>';
            return;
        }

        snapshot.docs.forEach(doc => {
            addToHistoryList(doc.data());
        });
    }, error => {
        historyList.innerHTML = `<p class="text-red-500">Error loading history. Check Firebase setup.</p>`;
        console.error("Firebase history error:", error);
    });
}


// --- Audio Control Logic ---

const audioContext = new (window.AudioContext || window.webkitAudioContext)();
let gainNode = audioContext.createGain();
gainNode.connect(audioContext.destination);
gainNode.gain.setValueAtTime(0.5, audioContext.currentTime);

function playMorseTone(durationMs) {
    if (audioContext.state === 'suspended') {
        audioContext.resume().then(() => {
            console.log("AudioContext resumed successfully.");
        }).catch(e => console.error("Could not resume AudioContext:", e));
    }

    const oscillator = audioContext.createOscillator();
    
    oscillator.connect(gainNode);

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(700, audioContext.currentTime);

    const durationSeconds = durationMs / 1000;

    gainNode.gain.setValueAtTime(0.5, audioContext.currentTime);

    oscillator.start(audioContext.currentTime);

    gainNode.gain.exponentialRampToValueAtTime(0.00001, audioContext.currentTime + durationSeconds);
    oscillator.stop(audioContext.currentTime + durationSeconds);
}

function playCode(code) {
    const dotDuration = 100;
    let delay = 0;

    code.split('').forEach(symbol => {
        if (symbol === '.') {
            setTimeout(() => playMorseTone(dotDuration), delay);
            delay += dotDuration * 2;
        } else if (symbol === '-') {
            setTimeout(() => playMorseTone(dotDuration * 3), delay);
            delay += dotDuration * 4;
        }
    });
}

// --- Navigation Logic ---

function setView(viewName) {
    if (audioContext.state === 'suspended') {
         audioContext.resume().catch(e => console.error("Could not resume AudioContext on view change:", e));
    }
    
    // Hide all views
    document.getElementById('view-translator').classList.add('hidden');
    document.getElementById('view-history').classList.add('hidden');
    document.getElementById('view-info').classList.add('hidden');
    document.getElementById('view-training').classList.add('hidden');
    
    // Remove active styles from nav buttons
    document.getElementById('nav-translator').classList.remove('bg-white', 'text-primary-dark', 'bg-primary-dark');
    document.getElementById('nav-history').classList.remove('bg-white', 'text-primary-dark', 'bg-primary-dark');
    document.getElementById('nav-training').classList.remove('bg-white', 'text-primary-dark', 'bg-primary-dark');
    document.getElementById('nav-info').classList.remove('bg-white', 'text-primary-dark', 'bg-primary-dark');
    
    // Restore default text color (white)
    document.getElementById('nav-translator').classList.add('text-white');
    document.getElementById('nav-history').classList.add('text-white');
    document.getElementById('nav-training').classList.add('text-white');
    document.getElementById('nav-info').classList.add('text-white');


    // Show the selected view
    document.getElementById(`view-${viewName}`).classList.remove('hidden');
    
    // Add active style to the selected nav button
    document.getElementById(`nav-${viewName}`).classList.remove('text-white', 'hover:bg-primary-dark');
    document.getElementById(`nav-${viewName}`).classList.add('bg-white', 'text-primary-dark');

    currentView = viewName;

    if (viewName === 'training') {
        resetTraining();
    } else if (viewName === 'history') {
        loadHistory();
    }
}

// --- Info Page Setup ---

function populateReferenceTable() {
    const tableBody = document.getElementById('morse-reference-body');
    let html = '';
    const characters = Object.keys(morseMap);
    
    for (let i = 0; i < Math.ceil(characters.length / 2); i++) {
        const char1 = characters[i];
        const code1 = morseMap[char1];

        const char2 = characters[i + Math.ceil(characters.length / 2)];
        const code2 = char2 ? morseMap[char2] : '';

        html += `
            <tr class="hover:bg-primary/5">
                <td class="px-6 py-4 whitespace-nowrap font-medium text-text-dark">${char1}</td>
                <td class="px-6 py-4 whitespace-nowrap font-mono text-secondary">${code1}</td>
                <td class="px-6 py-4 whitespace-nowrap font-medium text-text-dark">${char2 || ''}</td>
                <td class="px-6 py-4 whitespace-nowrap font-mono text-secondary">${code2}</td>
            </tr>
        `;
    }
    tableBody.innerHTML = html;
}


// --- Training System Logic ---

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('');
let currentTarget = '';
let morseInput = '';
let score = 0;
let attempts = 0;


function resetTraining() {
    score = 0;
    attempts = 0;
    document.getElementById('training-score').textContent = score;
    document.getElementById('training-attempts').textContent = attempts;
    document.getElementById('training-feedback').textContent = '';
    morseInput = '';
    updateMorseInputDisplay();
    setNewTarget();
}

function setNewTarget() {
    const randomIndex = Math.floor(Math.random() * alphabet.length);
    currentTarget = alphabet[randomIndex];
    
    document.getElementById('target-letter').textContent = currentTarget;
    document.getElementById('training-feedback').textContent = '';
    morseInput = '';
    updateMorseInputDisplay();

    playCode(morseMap[currentTarget]);
}

function updateMorseInputDisplay() {
    document.getElementById('morse-input-display').textContent = morseInput;
}

function inputMorse(symbol) {
    if (audioContext.state === 'suspended') {
         audioContext.resume().catch(e => console.error("Could not resume AudioContext on input:", e));
    }

    morseInput += symbol;
    updateMorseInputDisplay();
    
    if (symbol === '.') {
        playMorseTone(100);
    } else if (symbol === '-') {
        playMorseTone(300);
    }
}

function guessAndNext() {
    if (morseInput === '') {
        document.getElementById('training-feedback').textContent = 'Please enter a code first.';
        return;
    }

    attempts++;
    const targetCode = morseMap[currentTarget];
    const feedbackElement = document.getElementById('training-feedback');

    if (morseInput === targetCode) {
        score++;
        feedbackElement.textContent = '✅ Correct! Well done!';
        feedbackElement.classList.remove('text-red-500');
        feedbackElement.classList.add('text-green-500');
    } else {
        feedbackElement.innerHTML = `❌ Incorrect. The correct code for **${currentTarget}** is <span class="text-secondary font-bold">${targetCode}</span>.`;
        feedbackElement.classList.remove('text-green-500');
        feedbackElement.classList.add('text-red-500');
    }

    document.getElementById('training-score').textContent = score;
    document.getElementById('training-attempts').textContent = attempts;

    setTimeout(setNewTarget, 2000);
}

// --- Keyboard Listener for Training ---

document.addEventListener('keydown', (e) => {
    // Only handle keys if not focused on the main translator input
    if (document.activeElement.id === 'translator-input') {
        return;
    }

    if (currentView === 'training') {
        if (e.key === '.') {
            e.preventDefault();
            inputMorse('.');
        } else if (e.key === '-') {
            e.preventDefault();
            inputMorse('-');
        } else if (e.key === 'Enter') {
            e.preventDefault();
            guessAndNext();
        } else if (e.key === 'Backspace') {
            e.preventDefault();
            morseInput = morseInput.slice(0, -1);
            updateMorseInputDisplay();
        }
    }
});


// --- Initialization ---

window.onload = () => {
    setView('translator');
    populateReferenceTable();
};