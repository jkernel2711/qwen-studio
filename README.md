<div align="center">

# Qwen Studio

**Chat with local models. Send pictures and files, and run the web pages they write.**

![Python](https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)

<img src="docs/screenshot.jpg" width="860" alt="Qwen Studio">

</div>

A clean chat window for the AI models on your own computer. Nothing you type leaves it.

- **Drop in files:** text, code, CSVs or pictures.
- **Run what it builds.** When the model writes a web page, press **Preview**. It opens in a sealed frame with no internet and no access to your chats.
- **Change your mind:** edit a question or ask for another answer.
- **Search** old chats, and export one as Markdown.
- **Chats are saved in your browser only.**

## Quick start
```bash
git clone https://github.com/jkernel2711/qwen-studio.git
cd qwen-studio
ollama pull qwen3.5:4b
python3 server.py
```
Open http://127.0.0.1:7700.

On a Mac you can double-click **`OPEN.command`** instead. Needs [Ollama](https://ollama.com) with any chat model, and Python 3.9 or newer. There are no packages to install.

## Safe by design
A model can write anything, including code that tries to run in your browser. `web/markdown.js` turns replies into safe HTML, and `node --test test.js` checks that nothing a model writes can run on the page. `server.py` passes messages to Ollama and refuses requests from other websites.
