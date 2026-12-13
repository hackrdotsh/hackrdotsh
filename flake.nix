{
  description = "hackr.sh website";

  inputs = {
    nixpkgs.url = "github:nixos/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = {
    self,
    nixpkgs,
    flake-utils,
  }: let
    # Ant's own flake doesn't build at the moment, so use its release binaries.
    # On Linux these are the glibc builds: Ant installs native packages for its
    # own libc, and Vite runs on Node, which is glibc. scripts/install-ant.sh
    # pins the same release for CI.
    antVersion = "v17.2.e0ad9358.0";
    antTargets = {
      x86_64-linux = {
        target = "linux-x64";
        hash = "sha256-QD2KX53qVZhlFaDeKEImRSOvVtB6lF5FsZzXWl7vyD0=";
      };
      aarch64-linux = {
        target = "linux-aarch64";
        hash = "sha256-h4hiP10jCXDZzDj6np9sjczyPl9zv+B4XcMbD2unuHA=";
      };
      x86_64-darwin = {
        target = "darwin-x64";
        hash = "sha256-U692AM5xAIxALcWUg3O4OHotsM4YmDjV3/LXv1nd8Yw=";
      };
      aarch64-darwin = {
        target = "darwin-aarch64";
        hash = "sha256-4seqa7GhO6PZuy+pMCyHPqt76WKjB5SjiYgJDfRtgf0=";
      };
    };
  in
    flake-utils.lib.eachSystem (builtins.attrNames antTargets) (
      system: let
        pkgs = import nixpkgs {inherit system;};

        release = antTargets.${system};
        ant = pkgs.stdenvNoCC.mkDerivation {
          pname = "ant";
          version = antVersion;
          src = pkgs.fetchurl {
            url = "https://github.com/theMackabu/ant/releases/download/${antVersion}/ant-${release.target}";
            inherit (release) hash;
          };
          dontUnpack = true;
          nativeBuildInputs = pkgs.lib.optional pkgs.stdenv.hostPlatform.isLinux pkgs.autoPatchelfHook;
          buildInputs = pkgs.lib.optional pkgs.stdenv.hostPlatform.isLinux pkgs.stdenv.cc.cc.lib;
          installPhase = "install -Dm755 $src $out/bin/ant";
          meta.mainProgram = "ant";
        };

        # npm packages with native binaries (workerd, esbuild) link through nix-ld.
        nixLdEnv = ''
          export NIX_LD=$(nix eval --raw nixpkgs#stdenv.cc.bintools.dynamicLinker)
          export NIX_LD_LIBRARY_PATH="${pkgs.lib.makeLibraryPath (with pkgs; [
            stdenv.cc.cc
            openssl
            zlib
          ])}"
        '';
      in {
        packages.ant = ant;

        devShells.default = pkgs.mkShell {
          buildInputs = with pkgs; [
            ant
            nodejs_24
            biome
            worker-build
          ];

          shellHook = ''
            ${nixLdEnv}
            # workerd (vinext dev) needs a CA bundle for outbound TLS
            export SSL_CERT_FILE="/etc/ssl/certs/ca-certificates.crt"

            echo "vinext + Vite environment ready"
          '';
        };

        apps = let
          # Runs an Ant command with the env vars the native packages need.
          wrapAnt = cmd: {
            type = "app";
            program = "${pkgs.writeShellScript "ant-${cmd}" ''
              ${nixLdEnv}
              export SSL_CERT_FILE="/etc/ssl/certs/ca-certificates.crt"
              export PATH="${pkgs.lib.makeBinPath [ant pkgs.nodejs_24]}:$PATH"
              exec ant ${cmd} "$@"
            ''}";
          };
        in {
          install = wrapAnt "install";
          dev = wrapAnt "run dev";
          build = wrapAnt "run build";
        };
      }
    );
}
