# Vision

## The problem

Turning hours of recorded speech into text is slow and fragile when it is done as one
long job per medium: a crash loses the whole medium, the machine is either idle or out of
memory, a medium with two languages comes out wrong in one of them, and whoever needs the
text ends up polling for it or downloading whole videos.

## The product

**Speech to text for any audio or video at an address, as fast as the machine allows, in
every language its models cover, and without falling over.**

| Stakeholder | Needs | How the service answers |
|---|---|---|
| Applications | Ask for text and get it back without caring how | One request by API or by order; the result in the event or by API, in JSON, WebVTT, SubRip or text |
| Operators | Use the machine fully, never run out of memory | Windows in parallel; an engine that admits work by memory and slots and says when it is full |
| Multilingual content | Each part in its language | Languages found region by region; segments never mix two |
| Integrators | React to what happens | Orders and events on a message bus, with a contract |
| Security | No open door to the network or the data | Allow list of media hosts, private networks refused, engine without public port, scopes, short retention |

## Qualities

| Quality | Target | Measured |
|---|---|---|
| Speed | The model is the only bottleneck | The control plane alone handles about 650 hours of audio per hour of clock ([performance](../performance.md)) |
| Not falling over | Zero deaths by memory; a crash repeats at most the running windows | Admission by budget in the engine; recovery tested by killing the worker and the engine mid-work |
| Any language | Those of the catalogue; a missing one is refused with its code | `language_unsupported`, or `transcribed: false` for a secondary language |
| Several languages | Each region in its language | Tested with generated bilingual media, end to end with the real engine |
| Same text | Windows joined give the text of the whole | Windows are cut between regions of speech: no word is split |

## Out of scope

- Knowing where a medium comes from or what its text is for: the service reads an
  address and gives back a `reference` it does not interpret.
- Translating, captioning, storing media: other services do that, from its events.
- Keeping results: they are deleted after `RESULT_RETENTION_HOURS`.
