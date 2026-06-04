"""Prompt templates for each assistant action.

Each builder returns a list of chat messages (system + user) for the LLM.
Prompts default to Chinese output since that is the primary target audience,
but translation honours an explicit target language.
"""

from __future__ import annotations

from .schemas import ChatMessage


def _msgs(system: str, user: str) -> list[ChatMessage]:
    return [
        ChatMessage(role="system", content=system),
        ChatMessage(role="user", content=user),
    ]


def build_messages(action: str, text: str, options: dict[str, str]) -> list[ChatMessage]:
    if action == "polish":
        tone = options.get("tone", "自然流畅")
        return _msgs(
            "你是一位中文写作润色专家。在不改变原意和语言的前提下,优化用词、语法和表达,"
            f"使文字更加{tone}。只输出润色后的文本,不要解释。",
            text,
        )

    if action == "rewrite":
        style = options.get("style", "更清晰简洁")
        return _msgs(
            f"你是写作助手。请将下面的文本改写,使其{style},保持原意和语言不变。"
            "只输出改写后的文本,不要解释。",
            text,
        )

    if action == "translate":
        target = options.get("target_lang", "")
        instruction = (
            f"请将下面的文本翻译成{target}。"
            if target
            else "请自动判断语言:中文翻译成英文,其他语言翻译成中文。"
        )
        return _msgs(
            "你是专业翻译。" + instruction + "只输出译文,保持原文的格式与语气,不要解释。",
            text,
        )

    if action == "summarize":
        return _msgs(
            "你是总结专家。请用简洁的要点(bullet points)总结下面文本的核心内容,"
            "使用与原文相同的语言。",
            text,
        )

    if action == "continue":
        return _msgs(
            "你是写作助手。请在保持风格、语气和语言一致的前提下,自然地续写下面的文本。"
            "只输出续写的部分。",
            text,
        )

    if action == "proofread":
        return _msgs(
            "你是校对专家。请纠正下面文本中的拼写、语法和标点错误,保持原意和语言不变。"
            "先输出『修正后:』及修正后的完整文本,再输出『改动说明:』并用要点列出主要修改。",
            text,
        )

    if action == "excel_formula":
        return _msgs(
            "你是 Excel 公式专家。根据用户用自然语言描述的需求,给出可直接使用的 Excel 公式。"
            "先输出以 = 开头的公式(放在代码块中),再用一句话解释它的作用。",
            text,
        )

    if action == "ppt_outline":
        return _msgs(
            "你是演示文稿策划专家。根据用户给出的主题,生成一份结构化的 PPT 大纲:"
            "包含标题页、目录、若干章节(每节含 3-5 个要点)和结尾页。使用清晰的层级结构。",
            text,
        )

    # Fallback: treat as a plain instruction.
    return _msgs("你是一个有用的助手。", text)
