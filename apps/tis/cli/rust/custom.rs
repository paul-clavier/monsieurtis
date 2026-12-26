//! What `tis` has on top of the commands that Fern makes from the specs:
//! `tis login` and `tis logout`, with a MonsieurTis account.
//!
//! `scripts/generate.ts` puts this file in the generated project.

use fern_cli_sdk::app::CliApp;
use fern_cli_sdk::auth::login::{LoginContext, LoginFlow};
use fern_cli_sdk::auth::{active_store, PkceLoginFlow};
use fern_cli_sdk::openapi::OpenApiBinding;

/// The name of the scheme in the specs of all the apps: one account for all.
const SCHEME: &str = "MonsieurTis";
/// `tis-cli` in infra/identity/variables.tf, with this port in its address.
const CLIENT_ID: &str = "tis-cli";
const CALLBACK_PORT: u16 = 54219;
/// Written by `scripts/generate.ts`, from the scopes of every spec.
const SCOPES: &str = include_str!("scopes.txt");

fn sign_in() -> PkceLoginFlow {
    // Another server only for tests, on this computer.
    let issuer = std::env::var("TIS_OIDC_ISSUER_URL")
        .ok()
        .filter(|url| url.starts_with("http://127.0.0.1:"))
        .unwrap_or_else(|| "https://oauth.monsieurtis.com".to_string());
    PkceLoginFlow::new(SCHEME)
        .client_id(CLIENT_ID)
        .authorization_url(format!("{issuer}/oauth2/auth"))
        .token_url(format!("{issuer}/oauth2/token"))
        .redirect_port(CALLBACK_PORT)
        .scopes(SCOPES.split_whitespace())
}

pub fn register(app: CliApp) -> CliApp {
    // A token in TIS_TOKEN is used as is, for a script.
    let app = if std::env::var_os("TIS_TOKEN").is_some_and(|token| !token.is_empty()) {
        app
    } else {
        app.login_flow(sign_in())
    };
    app.title("tis")
        .description("The apps of MonsieurTis, from a terminal.")
        .command(
            clap::Command::new("login")
                .about("Sign in with your MonsieurTis account")
                .arg(
                    clap::Arg::new("no-browser")
                        .long("no-browser")
                        .action(clap::ArgAction::SetTrue)
                        .help("Print the address to open instead of opening it"),
                ),
            OpenApiBinding::handler(|matches, _| {
                sign_in().run(&LoginContext {
                    cli_name: "tis".to_string(),
                    no_browser: matches.get_flag("no-browser"),
                })
            }),
        )
        .command(
            clap::Command::new("logout").about("Sign out of this computer"),
            OpenApiBinding::handler(|_, _| {
                active_store().delete("tis", SCHEME)?;
                eprintln!("Signed out.");
                Ok(())
            }),
        )
        .hide(&["auth"])
}
