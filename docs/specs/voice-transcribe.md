# Jade 语音转文字（2026-12-21 拍板）

聊天里 Jade 点麦克风录音（最长 60 秒），语音条保留可播放；
回复生成前主机本地转文字进成员推理，单聊群聊都支持。
转失败明说（成员请她打字），绝不装懂。

## 通道

- 录音：浏览器 `MediaRecorder`（iOS mp4 / Chrome webm），
  字节随 `sendDailyChat.voice` 落 `daily_chat_inputs.voice_data`，
  `message` 先存占位「转文字中」。
- 转写：`flushDailyChat` 生成前调 privileged `chatTranscribe`，
  主机 ffmpeg 转 16k wav + Vosk 中文小模型
  （`vosk-model-small-cn-0.22`）本地转写，不出主机、不走云端。
  结果回填 `message`；失败回填失败明说。
- 播放：`readDailyVoice` 按请求取字节，列表不带字节。
- 清空聊天删输入行，语音字节一并删净。

为什么不用浏览器语音识别：Jade 手机 webview 里
`webkitSpeechRecognition` 大概率不可用；SDK 推理只收图片。
本地模型实测（2026-12-21）：8.5 秒中文句转写准确，
含模型加载约 5.5 秒，内存约 195MB。

## 主机依赖（不在仓库里）

模型与 venv 装在 `~/.local/share/aihouse-stt/`
（`AIHOUSE_STT_HOME` 可改路径），缺失时转写回 null、
聊天明说转不了，不影响其他功能。重装：

```sh
mkdir -p ~/.local/share/aihouse-stt && cd ~/.local/share/aihouse-stt
python3 -m venv venv
./venv/bin/pip install vosk
curl -LO https://alphacephei.com/vosk/models/vosk-model-small-cn-0.22.zip
unzip vosk-model-small-cn-0.22.zip
```

另需主机有 `ffmpeg`（与语音条合成共用）。
