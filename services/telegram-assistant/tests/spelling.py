"""How many Bulgarian words does the model break at each temperature? Needs hunspell and hunspell-bg.

    python3 spelling.py            (asks the model on port 8080, about 3 minutes)
"""

import json
import re
import subprocess
import urllib.request

QUESTIONS = [
    "Обясни какво е Kündigungsfrist и как се спазва.", "Как се кандидатства за Kindergeld?", "Кажи как научи ново умение и как ще го ползвам.",
    "Опиши как проверяваш курса на еврото за дадена дата.", "Обясни писмо от Stadtwerke за неплатена сметка.", "Какво правиш, ако откажа действие?",
    "Как се прави данъчна декларация в Германия?", "Напиши напомняне за час при лекар и какво да взема.", "Как да проверя дали имейл е измама?",
    "Обясни разликата между Miete и Nebenkosten.",
]


def ask(question: str, temperature: float, top_p: float) -> str:
    body = {"model": "heretic", "max_tokens": 3000, "temperature": temperature, "top_p": top_p, "messages": [
        {"role": "system", "content": "Отговаряй на български, кратко и просто."}, {"role": "user", "content": question}]}
    request = urllib.request.Request("http://127.0.0.1:8080/v1/chat/completions", json.dumps(body).encode(), {"content-type": "application/json"})
    with urllib.request.urlopen(request, timeout=600) as reply:
        return json.load(reply)["choices"][0]["message"].get("content") or ""


for temperature, top_p in ((1.0, 0.95), (0.6, 0.9), (0.3, 0.9), (0.1, 0.9)):
    text = "\n".join(ask(question, temperature, top_p) for question in QUESTIONS)
    words = [word for word in re.findall(r"\w+", text) if re.search("[а-яА-Я]", word)]
    mixed = [word for word in words if re.search("[a-zA-Z]", word)]
    unknown = subprocess.run(["hunspell", "-d", "bg_BG", "-i", "UTF-8", "-l"], input="\n".join(words), capture_output=True, text=True, check=True).stdout.split()
    broken = sorted({*unknown, *mixed})
    print(f"temperature {temperature}: {len(broken)} different unknown words in {len(words)}: {', '.join(broken)}", flush=True)
