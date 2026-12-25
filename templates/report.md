---
id: R-000
title: Title, up to 80 characters
summary: What happened, how bad it was and what to do, up to 180 characters.
published: YYYY-MM-DD
draft: true # set to false to publish
sanitized: false # set to true once names, numbers, paths and keys are removed
type: incident # incident, forensic, detection or project
severity: medium # informational, low, medium, high or critical
severityBasis: Why this rating, in one line.
tlp: CLEAR
tools: [Splunk]
timeline:
  - time: '09:10'
    event: First key moment
query:
  language: splunk
  code: |
    index=windows EventCode=4104
    | stats count by host
attack:
  - id: T1059.001
    name: PowerShell
    evidence: Which artifact proves it
artifacts:
  - kind: SHA-256
    value: hash goes here
    note: What it is
source:
  platform: Own lab
  status: own-lab # retired, public, own-lab or coursework
credit:
  kind: solo # for team work: kind: team, plus size: 3 and role: your part
# pdf: /files/report.pdf (put the file in public/files)
---

## Scope

## Findings

## Containment

## Recommendations
