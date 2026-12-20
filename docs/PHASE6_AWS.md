# Brake Lab deployment handoff

The showcase and Phase 6 use one same-origin POST route, /analyse. The seven-trace request still uses engine "atlas". The new "lab" request checks the selected experiment and two controls in a single explicit request. Continuous input, scanning and the 2,500 map points stay in the browser. No backend traffic is needed to replay a selection. No keys, user identity, original frame arrays or remote model are required.

## Local verification

Run `node atlas.cjs` for loopback Node. For [SAM local](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-cli-command-reference-sam-local-start-api.html), use an installed SAM CLI with its container runtime. Start in the project root.

```powershell
sam validate --lint --template-file atlas.yaml
sam build --template-file atlas.yaml
sam local start-api --template-file .aws-sam/build/template.yaml --port 3000
```

Run `node atlas.cjs --sam` in a second terminal. The loopback server proxies POST only to 127.0.0.1 port 3000. If SAM is unavailable the experiment stays in the browser. Neither SAM nor cloud deployment is required for the local Node demo.

## Batch protocol

Use application/json. This sample can be sent to the loopback URL printed by atlas.cjs.

```json
{"engine":"lab","id":"yamuna","vehicle":"hatch","mapped":false,"variant":0,"clear":false,"light":false,"gear":false,"points":[{"speed":96,"reaction":0.5},{"speed":96,"reaction":1.5},{"speed":96,"brake":null}]}
```

- IDs are yamuna, agumbe, zojila, atal and zuluk. Vehicle is hatch, suv, truck or bus. Variant defaults to 0 and accepts 0, 1 or 2. Optional booleans default to false. Clear changes both visibility and grip. Light removes payload. Gear engages engine retardation from launch.
- Each of 1–16 points supplies speed in km/h from 10 through 150 and exactly one of reaction or brake. Reaction is seconds after that speed's own first cue. Brake is absolute seconds or null for coast. Numeric times are 0–90 s. Unknown keys and oversized bodies are rejected. Maximum decoded body is 4,096 bytes. Invalid input returns 400, or 413 at the local size gate.
- A 200 body has runtime and points in request order. State is contact, late-contact, clear, no-cue or unknown. Impact is relative km/h, minimum is the smallest overlapping longitudinal gap in metres, stopDistance is from launch to first stop, reactionDistance is cue to pedal and pressureDistance is pressure onset to stop or terminal station. Times cue, brake, pressureTime, stopTime and end are absolute seconds. Peak is degrees Celsius. Null means unavailable. A late-contact end is after stopTime. No-cue means a reaction could not be scheduled. For a scheduled pedal beyond trace end the coast result applies and brake is null.
- Expected sample results are clear with about 12.3 m minimum gap, then contact at 40.6 and 89.1 km/h. The browser compares the full returned metrics with its independent runs. It aborts stale requests, waits at most 5 s and rate limits verification. On failure it retains the browser result. Manual retry only.
- Runtime local-node identifies Node. AWS_SAM_LOCAL=true takes precedence and identifies sam-local. For aws-lambda the handler requires Lambda environment and API Gateway context. The browser also requires HTTPS and the matching x-whiteout-runtime header. Other hosts may be unknown. The indicator reports runtime evidence, without cryptographic attestation.

## Authorized deployment operator only

No deployment commands were executed. Use the intended account and region. Review IAM, public access, budget notifications and the change set first. The stack serves private S3 objects via CloudFront origin access control. The HTTP API is public, including its direct URL. Add authentication before sharing if access should be restricted. [Gateway throttling](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-throttling.html) targets 2 requests/s with burst 5. [Reserved concurrency](https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html) defaults to two and needs sufficient unreserved account quota. Check this before deploying in a new account. The [Node 24 Lambda](https://docs.aws.amazon.com/lambda/latest/dg/lambda-nodejs.html) uses 512 MB, 10 s timeout and seven-day log retention. These limits do not cap costs.

After local validation and build, the following are operator commands for a reviewed release. Use only the stack's outputs for the bucket, distribution and site. Set the three PowerShell variables accordingly.

```powershell
node atlas.cjs --site
sam deploy --guided --template-file .aws-sam/build/template.yaml --stack-name whiteout-atlas --confirm-changeset
aws cloudformation describe-stacks --stack-name whiteout-atlas --query "Stacks[0].Outputs"
aws s3 sync release/atlas "s3://$Bucket/" --dryrun
aws s3 sync release/atlas "s3://$Bucket/"
aws cloudfront create-invalidation --distribution-id $DistributionId --paths "/*"
```

Review the dry run before uploading. Upload only release/atlas. Check JavaScript and CSS content types, GLB downloads, worker loading, catalogue and HTTPS POST parity through https://$Site/analyse. Verify anonymous direct S3 reads fail. Recheck the badge and test a disconnected API. Verify logs, latency and throttles. After judging, coordinate stack removal and separate cleanup of the retained bucket. The older template.yaml targets the separate Kestrel demo.

