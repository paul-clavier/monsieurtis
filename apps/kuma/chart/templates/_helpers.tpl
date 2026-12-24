{{- define "kuma.labels" -}}
app.kubernetes.io/part-of: kuma
app.kubernetes.io/managed-by: {{ .Release.Service }}
helm.sh/chart: {{ .Chart.Name }}-{{ .Chart.Version }}
{{- end }}

{{- define "kuma.image" -}}
{{ .root.Values.image.registry }}/{{ .name }}:{{ .root.Values.image.tag }}
{{- end }}

{{- define "kuma.dbCluster" -}}
{{ .Release.Name }}-db
{{- end }}
