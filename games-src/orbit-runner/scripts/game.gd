extends Node3D

const LANE_W := 5.0
const PLAYER_SPEED := 9.0
const BASE_FALL := 9.0

var player: MeshInstance3D
var cam: Camera3D
var hud: Label
var msg: Label
var obstacles: Array = []
var running := false
var score := 0.0
var fall_speed := BASE_FALL
var spawn_t := 0.0
var rng := RandomNumberGenerator.new()

func _ready() -> void:
	rng.randomize()
	_build_world()
	_show_title()
	if OS.has_environment("ORBIT_AUTOSTART"):
		_start()

func _build_world() -> void:
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.04, 0.05, 0.09)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.5, 0.55, 0.8)
	e.ambient_light_energy = 1.2
	env.environment = e
	add_child(env)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-55, -30, 0)
	sun.light_energy = 1.6
	add_child(sun)

	cam = Camera3D.new()
	cam.position = Vector3(0, 8.5, 11.0)
	cam.rotation_degrees = Vector3(-38, 0, 0)
	cam.fov = 62
	add_child(cam)

	# floor grid strip
	var floor := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(LANE_W * 1.6, 34)
	floor.mesh = pm
	var fm := StandardMaterial3D.new()
	fm.albedo_color = Color(0.10, 0.12, 0.20)
	fm.emission_enabled = true
	fm.emission = Color(0.06, 0.10, 0.22)
	floor.material_override = fm
	floor.position = Vector3(0, 0, -8)
	add_child(floor)

	player = MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(1.1, 1.1, 1.1)
	player.mesh = bm
	var pmat := StandardMaterial3D.new()
	pmat.albedo_color = Color(1.0, 0.33, 0.16)
	pmat.emission_enabled = true
	pmat.emission = Color(0.9, 0.25, 0.1)
	player.material_override = pmat
	player.position = Vector3(0, 0.65, 0)
	add_child(player)

	var layer := CanvasLayer.new()
	add_child(layer)
	hud = Label.new()
	hud.add_theme_font_size_override("font_size", 44)
	hud.position = Vector2(28, 24)
	layer.add_child(hud)
	msg = Label.new()
	msg.add_theme_font_size_override("font_size", 30)
	msg.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	msg.size = Vector2(720, 300)
	msg.position = Vector2(0, 420)
	layer.add_child(msg)

func _show_title() -> void:
	hud.text = ""
	msg.text = "ORBIT RUNNER\n\nDodge the falling blocks.\nArrow keys / A-D / drag to move.\n\nTap or press SPACE to start"
	running = false

func _start() -> void:
	for o in obstacles:
		o.queue_free()
	obstacles.clear()
	score = 0.0
	fall_speed = BASE_FALL
	spawn_t = 0.0
	player.position.x = 0.0
	msg.text = ""
	running = true

func _spawn() -> void:
	var o := MeshInstance3D.new()
	var m := BoxMesh.new()
	var w := rng.randf_range(0.9, 1.8)
	m.size = Vector3(w, 1.0, w)
	o.mesh = m
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.25, 0.75, 1.0)
	mat.emission_enabled = true
	mat.emission = Color(0.1, 0.5, 0.9)
	o.material_override = mat
	o.position = Vector3(rng.randf_range(-LANE_W * 0.5, LANE_W * 0.5), 0.5, -22.0)
	add_child(o)
	obstacles.append(o)

func _process(delta: float) -> void:
	if not running:
		if Input.is_action_pressed("ui_accept") or Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):
			_start()
		return

	# horizontal control
	var dir := 0.0
	if Input.is_action_pressed("ui_left"):
		dir -= 1.0
	if Input.is_action_pressed("ui_right"):
		dir += 1.0
	player.position.x = clamp(player.position.x + dir * PLAYER_SPEED * delta, -LANE_W * 0.5, LANE_W * 0.5)
	player.rotate_y(delta * 2.2)

	score += delta * 10.0
	fall_speed = BASE_FALL + score * 0.02
	spawn_t -= delta
	if spawn_t <= 0.0:
		spawn_t = max(0.28, 0.85 - score * 0.0007)
		_spawn()

	var pz := player.position.z
	for o in obstacles:
		o.position.z += fall_speed * delta
		o.rotate_y(delta * 1.4)
		if o.position.z > pz - 1.0 and o.position.z < pz + 1.0 and abs(o.position.x - player.position.x) < 1.0:
			_game_over()
			return
	var keep: Array = []
	for o in obstacles:
		if o.position.z > 6.0:
			o.queue_free()
		else:
			keep.append(o)
	obstacles = keep

	hud.text = "SCORE " + str(int(score))
	if OS.has_environment("ORBIT_AUTOSTART") and Engine.get_process_frames() % 45 == 0:
		print("AUTOTEST score=", int(score), " obstacles=", obstacles.size(), " speed=", snappedf(fall_speed, 0.1))

func _game_over() -> void:
	running = false
	msg.text = "GAME OVER\n\nScore " + str(int(score)) + "\n\nTap or press SPACE to run again"

func _input(event: InputEvent) -> void:
	if event is InputEventScreenDrag and running:
		player.position.x = clamp(player.position.x + event.relative.x * 0.02, -LANE_W * 0.5, LANE_W * 0.5)
