<?php

// php tests/text.php: the answer as plain text for a note.
require __DIR__ . '/../src/Agent/Markdown.php';

$markdown = "# Title\n\nSee **[the page](https://example.com/a_b)** and `v=spf1 include:_spf.example.com ~all`, *not* 2 * 3 * 4.\n\n| Record | Value |\n|---|:--:|\n| MX | `smtp.example.com` |\n\n- one\n* two\n\n\n\nhttps://example.com";
$expected = "Title\n\nSee the page (https://example.com/a_b) and v=spf1 include:_spf.example.com ~all, not 2 * 3 * 4.\n\nRecord | Value\nMX | smtp.example.com\n\n• one\n• two\n\nhttps://example.com";
$text = Box\Mod\Automatio\Agent\Markdown::toText($markdown);
if ($text !== $expected) {
    echo $text, "\n";
    exit(1);
}
echo "The text of a note is right.\n";
