var display = require('display');
var keyboardApi = require('keyboard');
var dialog = require('dialog');
var serial = require('serial');
var storage = require('storage');
var ir = require('ir');

var W = display.width();
var H = display.height();
var SIZE = W >= 200 ? 2 : 1;
var LINE = SIZE * 10 + 4;
var BLACK = display.color(0, 0, 0);
var WHITE = display.color(255, 255, 255);
var ACCENT = display.color(255, 160, 0);

var MODES = [
    { name: "Beamer", start: 0, end: PROJECTORS },
    { name: "TV", start: PROJECTORS, end: CODES.length },
    { name: "Beamer + TV", start: 0, end: CODES.length }
];
var DELAYS = [0, 20, 40, 80, 150, 250, 400, 600, 1000, 1500];

var delayIdx = 2;
var mode = 0;

// A code is "brand|label|frequency|table|one character per timing".
// Bruce's direct send commands show "Sending.." and wait 200 ms each time.
// Only transmitFile can send silently, so each code goes through a small
// temporary file in the internal flash, which is removed on exit.
var TMP = "/universal_ok.ir";

function send(code) {
    var f = code.split('|');
    var table = TABLES[f[3]];
    var packed = f[4];
    var out = [];
    for (var i = 0; i < packed.length; i++) out.push(table[packed.charCodeAt(i) - 35]);
    var data = out.join(' ');
    var file = "type: raw\nfrequency: " + f[2] + "\ndata: " + data + "\n#\n";
    if (storage.write({ fs: "littlefs", path: TMP }, file, "write")) ir.transmitFile(TMP, true);
    else serial.cmd('ir tx_raw ' + f[2] + ' "' + data + '"'); // slower fallback
}

function text(str, row, color) {
    display.setTextColor(color);
    display.drawString(str, 6, 4 + row * LINE);
}

function clear(status) {
    display.fill(BLACK);
    display.setTextSize(SIZE);
    text("Universal OK", 0, ACCENT);
    if (status) display.drawString(status, W - status.length * 6 * SIZE - 6, 4);
}

function drawMenu() {
    clear("");
    for (var i = 0; i < MODES.length; i++) {
        var n = MODES[i].end - MODES[i].start;
        var marker = i === mode ? "> " : "  ";
        text(marker + MODES[i].name + " (" + n + ")", i + 1, i === mode ? ACCENT : WHITE);
    }
    display.setTextSize(1);
    display.setTextColor(WHITE);
    display.drawString("OK: Start   Back: Exit", 6, 4 + 4 * LINE);
}

function drawRun(status, index) {
    var m = MODES[mode];
    var code = CODES[index].split('|');
    var total = m.end - m.start;
    var shown = index - m.start + 1;
    clear(status);
    text(BRANDS[code[0]], 1, WHITE);
    display.setTextSize(1);
    display.drawString(code[1], 6, 4 + 2 * LINE);
    display.setTextSize(SIZE);
    text(shown + "/" + total + "  " + DELAYS[delayIdx] + "ms", 3, WHITE);
    var y = 4 + 4 * LINE;
    display.drawRect(6, y, W - 12, 8, WHITE);
    display.drawFillRect(7, y + 1, Math.floor((W - 14) * shown / total), 6, ACCENT);
    if (status === "SENDING") {
        display.setTextSize(1);
        display.drawString("Back: Pause", 6, y + 12);
    }
}

// Forget key presses that happened while sending or in a dialog.
function flushKeys() {
    delay(200);
    keyboardApi.getSelPress();
    keyboardApi.getEscPress();
    keyboardApi.getPrevPress();
    keyboardApi.getNextPress();
}

// Paused: wheel picks a code. Returns the index to resume at, or -1 for the menu.
function pause(index) {
    var m = MODES[mode];
    flushKeys();
    drawRun("PAUSED", index);
    while (true) {
        if (keyboardApi.getPrevPress() && index > m.start) {
            index--;
            drawRun("PAUSED", index);
        }
        if (keyboardApi.getNextPress() && index < m.end - 1) {
            index++;
            drawRun("PAUSED", index);
        }
        if (keyboardApi.getEscPress()) return -1;
        if (keyboardApi.getSelPress()) {
            var choice = dialog.choice({ "Send again": "send", "Resume": "resume", "Menu": "menu" });
            if (choice === "resume") return index;
            if (choice === "send") send(CODES[index]);
            else if (choice !== "") return -1;
            flushKeys();
            drawRun("PAUSED", index);
        }
        delay(20);
    }
}

function run() {
    var m = MODES[mode];
    var index = m.start;
    flushKeys();
    while (index < m.end) {
        drawRun("SENDING", index);

        var paused = keyboardApi.getSelPress() || keyboardApi.getEscPress();
        if (!paused) {
            // A click during transmitFile is caught by Bruce, which then waits
            // (without drawing) for a second click: show our pause screen then.
            var started = now();
            send(CODES[index]);
            paused = now() - started > 700;
        }

        var waited = 0;
        while (!paused) {
            if (keyboardApi.getSelPress() || keyboardApi.getEscPress()) paused = true;
            if (keyboardApi.getPrevPress() && delayIdx > 0) {
                delayIdx--;
                drawRun("SENDING", index);
            }
            if (keyboardApi.getNextPress() && delayIdx < DELAYS.length - 1) {
                delayIdx++;
                drawRun("SENDING", index);
            }
            if (waited >= DELAYS[delayIdx]) break;
            delay(20);
            waited += 20;
        }

        if (paused) {
            // "index" is the code sent last, so it can be checked and repeated.
            var picked = pause(index);
            if (picked < 0) return;
            index = picked === index ? index + 1 : picked;
            flushKeys();
        } else {
            index++;
        }
    }
    drawRun("DONE", m.end - 1);
    flushKeys();
    while (!keyboardApi.getSelPress() && !keyboardApi.getEscPress()) delay(20);
}

flushKeys();
drawMenu();
while (true) {
    if (keyboardApi.getEscPress()) break;
    if (keyboardApi.getPrevPress()) {
        mode = (mode + MODES.length - 1) % MODES.length;
        drawMenu();
    }
    if (keyboardApi.getNextPress()) {
        mode = (mode + 1) % MODES.length;
        drawMenu();
    }
    if (keyboardApi.getSelPress()) {
        run();
        flushKeys();
        drawMenu();
    }
    delay(20);
}
if (storage.write({ fs: "littlefs", path: TMP }, "", "write")) storage.remove(TMP);
