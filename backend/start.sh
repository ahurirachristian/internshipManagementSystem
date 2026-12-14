#!/usr/bin/env bash
# Start the backend. Prefer the project's historical local JDK when present;
# otherwise derive JAVA_HOME from the java executable on PATH.
#
# Usage (from anywhere):
#   backend/start.sh spring-boot:run                          # dev profile (H2, default)
#   backend/start.sh spring-boot:run -Dspring-boot.run.profiles=mysql
#   backend/start.sh test
set -e

if [ -n "${JAVA_HOME:-}" ]; then
  if [ ! -x "$JAVA_HOME/bin/java" ]; then
    echo "JAVA_HOME does not contain an executable bin/java: $JAVA_HOME" >&2
    exit 1
  fi
else
  preferred_jdk="$HOME/.local/jdks/jdk-17.0.13+11"
  if [ -x "$preferred_jdk/bin/java" ]; then
    export JAVA_HOME="$preferred_jdk"
  else
    java_path=$(command -v java || true)
    if [ -z "$java_path" ]; then
      echo "Java was not found. Install a JDK or set JAVA_HOME to its directory." >&2
      exit 1
    fi
    java_path=$(readlink -f "$java_path")
    export JAVA_HOME="$(dirname "$(dirname "$java_path")")"
    if [ ! -x "$JAVA_HOME/bin/java" ]; then
      echo "Could not resolve JAVA_HOME from java executable: $java_path" >&2
      exit 1
    fi
  fi
fi

cd "$(dirname "$0")"

# Export backend/.env into the environment as a convenience for shell runs.
# Since springboot4-dotenv (pom.xml) was added, the spring.config.import line also
# loads .env natively on every OS/IDE; where both apply, real env vars (exported here)
# simply outrank the file — standard Spring precedence, no conflict.
# Line-by-line parse: safe for values containing '&', skips comments/blanks, strips CR,
# never evaluates values as shell code.
if [ -f .env ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    line=${line%$'\r'}
    case "$line" in ''|\#*) continue ;; esac
    key=${line%%=*}
    val=${line#*=}
    case "$val" in \"*\") val=${val#\"}; val=${val%\"} ;; \'*\') val=${val#\'}; val=${val%\'} ;; esac
    [ -n "$key" ] && export "$key=$val"
  done < .env
fi

exec ./mvnw "$@"
