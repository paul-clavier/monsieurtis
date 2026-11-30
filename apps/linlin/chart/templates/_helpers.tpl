{{- define "linlin.labels" -}}
app.kubernetes.io/part-of: linlin
app.kubernetes.io/managed-by: {{ .Release.Service }}
helm.sh/chart: {{ .Chart.Name }}-{{ .Chart.Version }}
{{- end }}

{{- define "linlin.image" -}}
{{ .root.Values.image.registry }}/{{ .name }}:{{ .root.Values.image.tag }}
{{- end }}

{{- define "linlin.dbCluster" -}}
{{ .Release.Name }}-db
{{- end }}

{{- define "linlin.host" -}}
{{ .sub }}.{{ .root.Values.domain }}
{{- end }}
