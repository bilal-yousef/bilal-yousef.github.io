---
title: Title, up to 80 characters
summary: The finding in one sentence, up to 180 characters. Shown in the list.
published: YYYY-MM-DD
draft: true # set to false to publish
sanitized: false # set to true once names, numbers, paths and keys are removed
featured: false # true puts it first on the home page
category: Digital forensics
tools: [Autopsy, Volatility]
tags: [windows]
attack:
  - id: T1547.001
    name: Registry Run Keys
    evidence: Which artifact proves it
source:
  platform: Hack The Box
  status: retired # retired, public, own-lab or coursework. Active labs may not be published.
credit:
  kind: solo # for team work: kind: team, plus size: 3 and role: your part
---

## What happened

Write here. Pictures go in this folder: `![What the picture shows](./picture.png)`.

## How I found it

```powershell title="find-run-keys.ps1" {1}
Get-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Run
```

## How to detect it
