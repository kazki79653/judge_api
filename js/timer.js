// 試合時間のカウントダウン
const timer_minutes = 25;
// 試合時間が0になると続けて始まる延長の時間
const timer_extra_minutes = 3;
// 試合時間の残りがこの分数になったらバイブレーションする
const timer_alerts = [15, 10, 5];
const timer_vibration = [500, 200, 500];
// 試合時間と延長がそれぞれ0になったときは、区別できるよう長めに3回
const timer_end_vibration = [800, 300, 800, 300, 800];
// 開始を押したときの短い振動。振動が使える状態かをその場で確かめられる
const timer_start_vibration = 200;

// 試合時間と延長は続けて進むので、合計の残り時間1つで管理する
const timer_extra = timer_extra_minutes * 60000;
const timer_total = timer_minutes * 60000 + timer_extra;

let timer_text, timer_extra_text, timer_toggle, timer_reset;
let timer_left = timer_total;                 // 停止中の残り時間(ミリ秒)
let timer_end = null;                         // 動作中の終了時刻。停止中はnull
let timer_checked = timer_left;               // 前回、通知の判定をしたときの残り時間
let timer_interval = null;
let timer_wake_lock = null;

// 1秒ずつ数えると画面が裏に回ったときに遅れるため、終了時刻との差から求める
function timer_remaining() {
    return timer_end === null ? timer_left : Math.max(0, timer_end - Date.now());
}

function timer_format(ms) {
    var seconds = Math.ceil(ms / 1000);
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function timer_draw() {
    var left = timer_remaining();
    timer_text.textContent = timer_format(Math.max(0, left - timer_extra));
    timer_extra_text.textContent = timer_format(Math.min(timer_extra, left));
    timer_toggle.textContent = timer_end === null ? "開始" : "停止";
    timer_toggle.disabled = left == 0;
    // 試合中の誤操作で消えないよう、リセットは停止中だけ押せる
    timer_reset.disabled = timer_end !== null;
}

function timer_vibrate(pattern) {
    // iPhoneのブラウザはvibrateに対応していない
    if (navigator.vibrate) {
        navigator.vibrate(pattern);
    }
}

function timer_tick() {
    // 画面が裏にある間は振動できないので、判定を戻ってきたときまで持ち越す
    if (timer_end === null || document.hidden) {
        return;
    }
    var left = timer_remaining();
    var reached = (alert_at) => timer_checked > alert_at && left <= alert_at;
    if (reached(timer_extra) || reached(0)) {
        timer_vibrate(timer_end_vibration);
    } else if (timer_alerts.some((m) => reached(m * 60000 + timer_extra))) {
        timer_vibrate(timer_vibration);
    }
    timer_checked = left;
    if (left == 0) {
        timer_stop();
    }
    timer_draw();
}

// 画面が消えると振動しないため、動作中は自動消灯を止める
async function timer_keep_awake() {
    if (!navigator.wakeLock || timer_wake_lock || document.hidden) {
        return;
    }
    try {
        var lock = await navigator.wakeLock.request("screen");
    } catch (e) {
        return;   // 省電力モードなどで拒否されてもタイマーは動かす
    }
    if (timer_end === null || timer_wake_lock) {
        lock.release();
        return;
    }
    timer_wake_lock = lock;
    lock.addEventListener("release", () => {
        if (timer_wake_lock === lock) {
            timer_wake_lock = null;
        }
    });
}

function timer_start() {
    timer_end = Date.now() + timer_left;
    timer_interval = setInterval(timer_tick, 200);
    timer_keep_awake();
}

function timer_stop() {
    timer_left = timer_remaining();
    timer_end = null;
    clearInterval(timer_interval);
    if (timer_wake_lock) {
        timer_wake_lock.release();
        timer_wake_lock = null;
    }
}

window.addEventListener("load", () => {
    timer_text = document.getElementById("timer-text");
    timer_extra_text = document.getElementById("timer-extra");
    timer_toggle = document.getElementById("timer-toggle");
    timer_reset = document.getElementById("timer-reset");
    timer_toggle.addEventListener("click", () => {
        if (timer_end === null) {
            timer_start();
            timer_vibrate(timer_start_vibration);
        } else {
            timer_tick();   // 停止と同時に通知時刻を過ぎていた場合の取りこぼしを防ぐ
            if (timer_end !== null) {
                timer_stop();
            }
        }
        timer_draw();
    });
    timer_reset.addEventListener("click", () => {
        timer_left = timer_total;
        timer_checked = timer_left;
        timer_draw();
    });
    // 裏に回ると自動消灯の停止は解除されるので、戻ったときに取り直す
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden && timer_end !== null) {
            timer_tick();
            timer_keep_awake();
        }
    });
    timer_draw();
});
