# nothing cli

`nothing`, the command line of [getnothing](https://github.com/getnothing): copy [nothing ui](https://github.com/getnothing/ui) components into your project as source you own, apply a theme from one file, and update installed components without losing local edits.

> In development. The registry it reads is already published: [getnothing.github.io/ui/r/index.json](https://getnothing.github.io/ui/r/index.json).

## Planned

```sh
npx @getnothing/cli init            # detect the stack, write nothing.json, install tokens and a theme
npx @getnothing/cli add button dialog
npx @getnothing/cli theme apply editorial
npx @getnothing/cli diff            # local edits vs the registry
```

## License

MIT
