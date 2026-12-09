# Local editor source kit

The active installation is `D:/Logica Virtual Office/video-production`. This directory retains the editable Remotion source, its lockfile and test assets, the process-local environment script, installed toolchain manifest and the small recorded FFmpeg compatibility patch.

See `docs/logica-video-production.md` for the employee workflow and limits. These are local workspace resources, not a new uploader or scheduler. Third-party sources and large runtimes remain pinned in the active installation and are not bundled here.

To restore the Remotion project, copy the `remotion` directory to a separate local project, run `npm.cmd ci`, then `npm.cmd run dev`. Render the `LogicaVertical` composition with explicit job props/output. The bundled voice is a Windows-local synthesized test clip; the logo is the existing Logica app asset. Default props mark the sample TEST / NOT POSTED. No paid video generation was used.

The toolchain manifest records this computer's paths; verify them on another machine. Review company production licensing before real Remotion production use. Do not copy a job's originals over another job or silently replace upstream sources without retaining the recorded patch.
