# FAQ

Quick answers about Ludovic Toinel and this site.

## Who is Ludovic Toinel?

Ludovic Toinel is a fullstack architect at Capgemini, where he designs and evolves
complex fullstack architectures and brings innovation to life. He is also a tech
blogger (Geeek.org), an open-source contributor, an ethical hacker, a photographer
and an FPV drone pilot.

## What is Geeek.org?

[Geeek.org](https://www.geeek.org) is Ludovic Toinel's long-running tech blog. It
decodes tech news and shares his experiments in web, AI, cybersecurity and gadgets.

## What is Apollovan?

[Apollovan](https://apollovan.fr) is Ludovic Toinel's travel site: it chronicles his
road trips in a converted van.

## How can I contact Ludovic Toinel?

The quickest way is the terminal on this site: type `msg` followed by your message,
and add your e-mail address if you would like an answer. He is also on
[LinkedIn](https://www.linkedin.com/in/ltoinel), [GitHub](https://github.com/ltoinel)
and [X](https://x.com/ltoinel).

## What is this website?

%HOST% is Ludovic Toinel's personal portal, built as an interactive terminal: type
`help` to list the commands, `about` to learn more, or `ls` to browse the files. It
is a static site made with Astro, and its source code is open:
[LudOS on GitHub](https://github.com/ltoinel/LudOS).

## Are the online tools free?

Yes. Every tool on this site (password and QR code generators, JSON, JWT and regex
helpers, DNS lookups and more) is free, needs no account and runs in your browser.
Most work entirely locally; network tools such as `dig`, `whois`, `geoip` or
`weather` query public third-party services.

## Does the AI on this site send my data to a server?

No. The `llm` and `denree` commands run a language model locally in your browser
through WebGPU: the model is downloaded once, then your prompts are processed on your
device. Only when `denree` uses a network tool (such as `weather`) does that tool's
query reach its third-party service.
