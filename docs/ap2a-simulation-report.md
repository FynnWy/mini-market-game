# AP2A simulation report

Real engine, layout 7, AP1 gate on, 50 ms steps. Proposal curves from tests/sim/ap2/economy.ts.
Windows are the last five minutes before each checkpoint (or since the previous one).

## Rollout 1, active

| Minute |   Earned | Income/min | Orders/min | Purchases (levels) | Gap median / max | Can invest | Till 1 / 2 busy | Sellers busy | Waiting at stands | Empty stand | Carts full | Player helping | Walkouts |
| ------ | -------: | ---------: | ---------: | -----------------: | ---------------: | ---------: | --------------: | -----------: | ----------------: | ----------: | ---------: | -------------: | -------: |
| 5      |     $996 |       $200 |       13.0 |            12 (12) |        20 / 63 s |       50 % |        65 % / – |         41 % |               0.6 |        11 % |       80 % |           33 % |        0 |
| 10     |   $3,165 |       $434 |       15.4 |            20 (20) |        12 / 43 s |       69 % |        71 % / – |         47 % |               0.1 |         4 % |       86 % |           38 % |        0 |
| 20     |   $13.2K |     $1,235 |       21.4 |            25 (25) |        10 / 31 s |       61 % |        76 % / – |         43 % |               1.7 |        34 % |       97 % |            7 % |        0 |
| 30     |   $42.5K |     $3,852 |       29.8 |            45 (45) |         6 / 28 s |       52 % |        73 % / – |         40 % |               1.3 |        16 % |       96 % |           10 % |        0 |
| 60     |   $1.01M |     $77.8K |       40.8 |            37 (37) |         5 / 28 s |       99 % |     52 % / 22 % |         29 % |               0.0 |         0 % |       92 % |           35 % |        0 |
| 120    |  $29.89M |     $1.04M |       55.8 |            26 (26) |        11 / 34 s |       97 % |     38 % / 17 % |         38 % |               0.0 |         0 % |       92 % |           42 % |        0 |
| 240    | $440.44M |     $5.75M |       68.0 |            14 (14) |        17 / 57 s |      100 % |      25 % / 7 % |         45 % |               0.1 |         0 % |       93 % |           51 % |        0 |

| Minute |                      Departments: quality (stage) / sellers / speed |                                                              Store | Level | Top price | Dearest next level | Department share of sales | Cash / office vault |
| ------ | ------------------------------------------------------------------: | -----------------------------------------------------------------: | ----: | --------: | -----------------: | ------------------------: | ------------------: |
| 5      |         tomato 5 (1) / 1 / 1, egg 1 (1) / 1 / 1, corn 1 (1) / 1 / 1 |           checkout 1, helpers 1, carts 0, marketing 0, expansion 0 |     4 |       $36 |               $600 |                     100 % |            $97 / $0 |
| 10     |         tomato 9 (1) / 1 / 1, egg 6 (1) / 1 / 1, corn 4 (1) / 1 / 1 |           checkout 3, helpers 1, carts 1, marketing 1, expansion 1 |     6 |       $36 |               $600 |                      94 % |           $137 / $0 |
| 20     |        tomato 12 (2) / 1 / 6, egg 6 (1) / 1 / 5, corn 7 (1) / 1 / 1 |           checkout 5, helpers 2, carts 4, marketing 4, expansion 2 |     9 |       $36 |               $600 |                      66 % |           $109 / $0 |
| 30     |     tomato 25 (3) / 1 / 9, egg 18 (2) / 2 / 10, corn 14 (2) / 1 / 9 |           checkout 5, helpers 3, carts 6, marketing 5, expansion 4 |    13 |      $116 |             $2,100 |                      78 % |         $519 / $382 |
| 60     |    tomato 88 (5) / 3 / 18, egg 75 (5) / 2 / 10, corn 60 (4) / 1 / 9 |    checkout 6 + 2nd, helpers 5, carts 9, marketing 11, expansion 4 |    23 |    $1,770 |             $22.2K |                      97 % |     $30.1K / $4,230 |
| 120    | tomato 179 (7) / 3 / 18, egg 153 (7) / 2 / 10, corn 133 (6) / 1 / 9 |  checkout 13 + 2nd, helpers 9, carts 18, marketing 18, expansion 4 |    41 |    $14.1K |            $413.0K |                     100 % |    $187.0K / $82.2K |
| 240    | tomato 266 (9) / 3 / 18, egg 248 (8) / 2 / 10, corn 218 (8) / 1 / 9 | checkout 30 + 2nd, helpers 15, carts 35, marketing 30, expansion 4 |    74 |    $69.1K |             $5.79M |                     100 % |    $5.78M / $751.0K |

## Rollout 1, automation

| Minute |   Earned | Income/min | Orders/min | Purchases (levels) | Gap median / max | Can invest | Till 1 / 2 busy | Sellers busy | Waiting at stands | Empty stand | Carts full | Player helping | Walkouts |
| ------ | -------: | ---------: | ---------: | -----------------: | ---------------: | ---------: | --------------: | -----------: | ----------------: | ----------: | ---------: | -------------: | -------: |
| 5      |     $911 |       $183 |       12.6 |            12 (12) |        17 / 70 s |       45 % |        70 % / – |         43 % |               0.6 |        10 % |       85 % |           21 % |        0 |
| 10     |   $2,259 |       $270 |       13.6 |            13 (13) |        16 / 67 s |       67 % |        87 % / – |         44 % |               0.1 |         2 % |       96 % |            6 % |        0 |
| 20     |   $9,768 |       $978 |       18.8 |            26 (26) |        10 / 25 s |       76 % |        74 % / – |         53 % |               1.6 |        22 % |       95 % |            1 % |        0 |
| 30     |   $34.9K |     $3,020 |       26.8 |            46 (46) |         6 / 28 s |       46 % |        69 % / – |         39 % |               1.4 |        26 % |       97 % |            1 % |        0 |
| 60     |  $562.2K |     $41.3K |       39.6 |            36 (36) |         9 / 29 s |       92 % |     60 % / 26 % |         37 % |               0.1 |         0 % |       92 % |            6 % |        0 |
| 120    |  $18.71M |    $617.3K |       53.8 |            23 (23) |        12 / 33 s |      100 % |     45 % / 15 % |         53 % |               0.2 |         0 % |       90 % |            1 % |        0 |
| 240    | $292.13M |     $5.10M |       68.0 |            15 (15) |        21 / 51 s |      100 % |      28 % / 6 % |         66 % |               0.9 |         0 % |       92 % |            0 % |        0 |

| Minute |                      Departments: quality (stage) / sellers / speed |                                                              Store | Level | Top price | Dearest next level | Department share of sales | Cash / office vault |
| ------ | ------------------------------------------------------------------: | -----------------------------------------------------------------: | ----: | --------: | -----------------: | ------------------------: | ------------------: |
| 5      |         tomato 4 (1) / 1 / 1, egg 3 (1) / 1 / 1, corn 1 (1) / 1 / 1 |           checkout 1, helpers 1, carts 0, marketing 0, expansion 0 |     4 |       $36 |               $600 |                     100 % |            $23 / $0 |
| 10     |         tomato 6 (1) / 1 / 1, egg 5 (1) / 1 / 1, corn 3 (1) / 1 / 1 |           checkout 2, helpers 1, carts 1, marketing 1, expansion 1 |     6 |       $36 |               $600 |                     100 % |             $1 / $0 |
| 20     |        tomato 10 (2) / 1 / 1, egg 8 (1) / 1 / 1, corn 9 (1) / 1 / 1 |           checkout 3, helpers 2, carts 3, marketing 2, expansion 2 |     9 |       $36 |               $600 |                      84 % |           $268 / $0 |
| 30     |     tomato 25 (3) / 2 / 11, egg 17 (2) / 1 / 6, corn 13 (2) / 1 / 8 |           checkout 5, helpers 3, carts 6, marketing 5, expansion 3 |    12 |      $116 |             $1,500 |                      80 % |           $397 / $0 |
| 60     |    tomato 78 (5) / 2 / 11, egg 62 (4) / 2 / 12, corn 50 (4) / 1 / 8 |    checkout 6 + 2nd, helpers 5, carts 9, marketing 11, expansion 4 |    22 |    $1,312 |             $16.9K |                      97 % |       $2,294 / $538 |
| 120    | tomato 161 (7) / 2 / 11, egg 143 (6) / 2 / 12, corn 120 (6) / 1 / 8 |  checkout 13 + 2nd, helpers 9, carts 18, marketing 18, expansion 4 |    40 |    $10.6K |            $311.3K |                     100 % |    $138.8K / $75.0K |
| 240    | tomato 254 (9) / 2 / 11, egg 236 (8) / 2 / 12, corn 201 (8) / 1 / 8 | checkout 29 + 2nd, helpers 15, carts 34, marketing 30, expansion 4 |    72 |    $66.0K |             $4.91M |                     100 % |    $2.01M / $228.0K |

## Rollout 2, active

| Minute |   Earned | Income/min | Orders/min | Purchases (levels) | Gap median / max | Can invest | Till 1 / 2 busy | Sellers busy | Waiting at stands | Empty stand | Carts full | Player helping | Walkouts |
| ------ | -------: | ---------: | ---------: | -----------------: | ---------------: | ---------: | --------------: | -----------: | ----------------: | ----------: | ---------: | -------------: | -------: |
| 5      |     $996 |       $200 |       13.0 |            12 (12) |        20 / 63 s |       50 % |        65 % / – |         41 % |               0.6 |        11 % |       80 % |           33 % |        0 |
| 10     |   $3,667 |       $534 |       15.4 |            21 (21) |        11 / 43 s |       55 % |        73 % / – |         40 % |               0.1 |         0 % |       87 % |           35 % |        0 |
| 20     |   $28.3K |     $3,371 |       24.0 |            59 (59) |         4 / 23 s |       80 % |        75 % / – |         32 % |               1.4 |        14 % |       97 % |            1 % |        0 |
| 30     |  $268.3K |     $34.5K |       30.4 |          122 (122) |         1 / 11 s |       95 % |        79 % / – |         33 % |               0.3 |         0 % |       98 % |            4 % |        0 |
| 60     |   $9.73M |    $717.6K |       34.2 |            75 (75) |         3 / 15 s |      100 % |     49 % / 23 % |         35 % |               0.2 |         0 % |       94 % |            1 % |        0 |
| 120    | $210.30M |     $6.21M |       44.2 |            49 (49) |         6 / 17 s |      100 % |     34 % / 17 % |         46 % |               0.5 |         0 % |       94 % |            6 % |        0 |
| 240    |   $3.34B |    $52.60M |       61.6 |            27 (27) |        11 / 29 s |      100 % |      23 % / 9 % |         36 % |               1.8 |         0 % |       95 % |           10 % |        0 |
| 480    |  $41.20B |   $286.11M |       64.2 |            10 (10) |        38 / 44 s |      100 % |      22 % / 7 % |         37 % |               1.6 |         0 % |       95 % |           20 % |        0 |

| Minute |                                                                                                                                                    Departments: quality (stage) / sellers / speed |                                                              Store | Level | Top price | Dearest next level | Department share of sales | Cash / office vault |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | -----------------------------------------------------------------: | ----: | --------: | -----------------: | ------------------------: | ------------------: |
| 5      |                                                                                                                                       tomato 5 (1) / 1 / 1, egg 1 (1) / 1 / 1, corn 1 (1) / 1 / 1 |           checkout 1, helpers 1, carts 0, marketing 0, expansion 0 |     4 |       $36 |               $600 |                     100 % |            $97 / $0 |
| 10     |                                                                                                                                      tomato 10 (2) / 1 / 1, egg 5 (1) / 1 / 1, corn 3 (1) / 1 / 1 |           checkout 3, helpers 1, carts 1, marketing 1, expansion 1 |     6 |       $84 |               $600 |                     100 % |            $69 / $0 |
| 20     |                                                                 tomato 22 (2) / 2 / 10, egg 5 (1) / 1 / 8, corn 10 (2) / 1 / 1, coffee 10 (2) / 1 / 1, berry 11 (2) / 1 / 1, garden 1 (1) / 1 / 1 |           checkout 5, helpers 2, carts 5, marketing 5, expansion 3 |    10 |      $168 |             $1,500 |                     100 % |        $19 / $1,097 |
| 30     |                   tomato 49 (3) / 2 / 10, egg 18 (2) / 2 / 8, corn 33 (3) / 1 / 1, coffee 31 (3) / 1 / 1, berry 33 (3) / 1 / 1, garden 7 (1) / 1 / 1, bakery 34 (3) / 1 / 1, dairy 27 (3) / 1 / 1 |          checkout 5, helpers 3, carts 7, marketing 10, expansion 4 |    14 |    $1,094 |             $3,293 |                     100 % |     $1,483 / $23.1K |
| 60     |                tomato 110 (6) / 2 / 10, egg 68 (4) / 2 / 8, corn 77 (5) / 1 / 1, coffee 97 (5) / 1 / 1, berry 97 (5) / 1 / 1, garden 103 (6) / 1 / 1, bakery 89 (5) / 1 / 1, dairy 88 (5) / 1 / 1 |    checkout 6 + 2nd, helpers 5, carts 9, marketing 11, expansion 4 |    23 |    $18.5K |             $90.7K |                     100 % |    $22.9K / $898.0K |
| 120    |          tomato 195 (7) / 2 / 10, egg 148 (6) / 2 / 8, corn 165 (7) / 1 / 1, coffee 174 (7) / 1 / 1, berry 179 (7) / 1 / 1, garden 191 (7) / 1 / 1, bakery 172 (7) / 1 / 1, dairy 173 (7) / 1 / 1 |  checkout 12 + 2nd, helpers 8, carts 17, marketing 17, expansion 4 |    38 |    $81.1K |             $1.05M |                     100 % |   $252.2K / $839.8K |
| 240    |         tomato 294 (9) / 2 / 10, egg 232 (8) / 2 / 8, corn 255 (9) / 1 / 1, coffee 269 (9) / 6 / 36, berry 275 (9) / 1 / 1, garden 288 (9) / 1 / 1, bakery 265 (9) / 1 / 1, dairy 264 (9) / 1 / 1 | checkout 27 + 2nd, helpers 14, carts 32, marketing 30, expansion 4 |    68 |   $495.8K |            $15.78M |                     100 % |   $13.58M / $10.47M |
| 480    | tomato 391 (11) / 2 / 10, egg 326 (10) / 2 / 8, corn 350 (11) / 1 / 1, coffee 363 (11) / 6 / 36, berry 365 (11) / 1 / 1, garden 382 (11) / 1 / 1, bakery 356 (11) / 1 / 1, dairy 352 (11) / 1 / 1 | checkout 30 + 2nd, helpers 20, carts 47, marketing 30, expansion 4 |   111 |    $2.65M |           $201.31M |                     100 % |    $69.73M / $8.80M |

## Rollout 2, automation

| Minute |   Earned | Income/min | Orders/min | Purchases (levels) | Gap median / max | Can invest | Till 1 / 2 busy | Sellers busy | Waiting at stands | Empty stand | Carts full | Player helping | Walkouts |
| ------ | -------: | ---------: | ---------: | -----------------: | ---------------: | ---------: | --------------: | -----------: | ----------------: | ----------: | ---------: | -------------: | -------: |
| 5      |     $911 |       $183 |       12.6 |            12 (12) |        17 / 70 s |       45 % |        70 % / – |         43 % |               0.6 |        10 % |       85 % |           21 % |        0 |
| 10     |   $2,259 |       $270 |       13.6 |            13 (13) |        16 / 67 s |       67 % |        87 % / – |         42 % |               0.1 |         2 % |       96 % |            6 % |        0 |
| 20     |   $16.2K |     $1,739 |       18.2 |            38 (38) |         6 / 35 s |       75 % |        68 % / – |         36 % |               3.4 |        26 % |       99 % |            2 % |        0 |
| 30     |  $108.7K |     $14.0K |       29.6 |            98 (98) |         2 / 13 s |       90 % |        79 % / – |         33 % |               0.6 |         0 % |       97 % |            1 % |        0 |
| 60     |   $7.26M |    $561.7K |       34.0 |            84 (84) |         3 / 16 s |       99 % |     48 % / 24 % |         34 % |               0.2 |         0 % |       93 % |            1 % |        0 |
| 120    | $182.97M |     $5.50M |       43.0 |            55 (55) |         5 / 17 s |      100 % |     37 % / 17 % |         45 % |               0.4 |         0 % |       94 % |            3 % |        0 |
| 240    |   $2.96B |    $48.17M |       60.6 |            40 (40) |         2 / 28 s |      100 % |      28 % / 7 % |         47 % |               1.5 |         0 % |       92 % |            4 % |        0 |
| 480    |  $38.47B |   $269.03M |       62.6 |              9 (9) |        39 / 52 s |      100 % |      22 % / 7 % |         48 % |               1.4 |         0 % |       95 % |            3 % |        0 |

| Minute |                                                                                                                                                    Departments: quality (stage) / sellers / speed |                                                              Store | Level | Top price | Dearest next level | Department share of sales | Cash / office vault |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | -----------------------------------------------------------------: | ----: | --------: | -----------------: | ------------------------: | ------------------: |
| 5      |                                                                                                                                       tomato 4 (1) / 1 / 1, egg 3 (1) / 1 / 1, corn 1 (1) / 1 / 1 |           checkout 1, helpers 1, carts 0, marketing 0, expansion 0 |     4 |       $36 |               $600 |                     100 % |            $23 / $0 |
| 10     |                                                                                                                                       tomato 6 (1) / 1 / 1, egg 5 (1) / 1 / 1, corn 3 (1) / 1 / 1 |           checkout 2, helpers 1, carts 1, marketing 1, expansion 1 |     6 |       $36 |               $600 |                     100 % |             $1 / $0 |
| 20     |                                                                                           tomato 15 (2) / 1 / 8, egg 5 (1) / 1 / 1, corn 4 (1) / 1 / 2, coffee 8 (1) / 1 / 1, berry 2 (1) / 1 / 1 |           checkout 5, helpers 2, carts 5, marketing 4, expansion 2 |     9 |      $114 |               $720 |                     100 % |           $141 / $0 |
| 30     |                     tomato 34 (3) / 2 / 12, egg 8 (1) / 2 / 8, corn 22 (2) / 1 / 2, coffee 25 (3) / 1 / 1, berry 22 (2) / 1 / 1, garden 4 (1) / 1 / 1, bakery 7 (1) / 1 / 1, dairy 21 (2) / 1 / 1 |           checkout 5, helpers 3, carts 7, marketing 9, expansion 4 |    13 |      $557 |             $2,121 |                     100 % |       $986 / $7,068 |
| 60     |                 tomato 100 (6) / 2 / 12, egg 63 (4) / 2 / 8, corn 80 (5) / 1 / 2, coffee 88 (5) / 1 / 1, berry 91 (5) / 1 / 1, garden 95 (5) / 1 / 1, bakery 86 (5) / 1 / 1, dairy 84 (5) / 1 / 1 |    checkout 6 + 2nd, helpers 5, carts 9, marketing 11, expansion 4 |    22 |    $10.4K |             $54.0K |                     100 % |    $24.3K / $684.4K |
| 120    |          tomato 189 (7) / 2 / 12, egg 141 (6) / 2 / 8, corn 157 (7) / 1 / 2, coffee 168 (7) / 1 / 1, berry 171 (7) / 1 / 1, garden 186 (7) / 1 / 1, bakery 167 (7) / 1 / 1, dairy 164 (7) / 1 / 1 |  checkout 12 + 2nd, helpers 8, carts 17, marketing 17, expansion 4 |    38 |    $78.8K |            $914.5K |                     100 % |   $486.8K / $13.26M |
| 240    |         tomato 288 (9) / 2 / 12, egg 224 (8) / 2 / 8, corn 250 (9) / 1 / 2, coffee 261 (9) / 3 / 23, berry 276 (9) / 1 / 1, garden 285 (9) / 1 / 1, bakery 264 (9) / 1 / 1, dairy 256 (9) / 1 / 1 | checkout 26 + 2nd, helpers 14, carts 31, marketing 30, expansion 4 |    67 |   $494.0K |            $14.66M |                     100 % |    $8.00M / $12.72M |
| 480    | tomato 383 (11) / 2 / 12, egg 321 (10) / 2 / 8, corn 346 (10) / 1 / 2, coffee 360 (11) / 3 / 23, berry 364 (11) / 1 / 1, garden 379 (11) / 1 / 1, bakery 355 (11) / 1 / 1, dairy 352 (11) / 1 / 1 | checkout 30 + 2nd, helpers 20, carts 47, marketing 30, expansion 4 |   111 |    $2.65M |           $201.31M |                     100 % |   $63.77M / $80.01M |

## Stage reached (first time)

| Run                   | Department |   q10 |   q25 |   q50 |    q75 |   q100 |   q150 |   q200 |   q250 |   q300 |
| --------------------- | ---------: | ----: | ----: | ----: | -----: | -----: | -----: | -----: | -----: | -----: |
| Rollout 1, active     |     tomato | 10:00 | 28:44 | 42:18 |  51:59 | 1:04 h | 1:35 h | 2:20 h | 3:23 h |      – |
| Rollout 1, active     |        egg | 22:49 | 35:07 | 46:57 |  59:45 | 1:12 h | 1:52 h | 2:47 h |      – |      – |
| Rollout 1, active     |       corn | 23:11 | 36:58 | 52:45 | 1:08 h | 1:27 h | 2:16 h | 3:25 h |      – |      – |
| Rollout 1, automation |     tomato | 12:23 | 29:34 | 45:12 |  57:43 | 1:12 h | 1:46 h | 2:35 h | 3:44 h |      – |
| Rollout 1, automation |        egg | 22:48 | 40:17 | 51:30 | 1:05 h | 1:21 h | 2:03 h | 3:04 h |      – |      – |
| Rollout 1, automation |       corn | 21:13 | 39:07 | 59:02 | 1:16 h | 1:37 h | 2:32 h | 3:52 h |      – |      – |
| Rollout 2, active     |     tomato |  9:28 | 22:08 | 30:11 |  45:46 |  53:28 | 1:20 h | 2:01 h | 3:00 h | 4:07 h |
| Rollout 2, active     |        egg | 24:30 | 38:19 | 49:25 | 1:00 h | 1:22 h | 2:00 h | 3:09 h | 4:22 h | 6:30 h |
| Rollout 2, active     |       corn | 19:59 | 23:59 | 40:20 |  57:15 | 1:08 h | 1:43 h | 2:32 h | 3:44 h | 5:25 h |
| Rollout 2, active     |     coffee | 17:55 | 26:01 | 38:03 |  47:09 | 1:01 h | 1:35 h | 2:19 h | 3:22 h | 4:43 h |
| Rollout 2, active     |      berry | 19:33 | 23:19 | 36:33 |  49:00 | 1:01 h | 1:34 h | 2:17 h | 3:17 h | 4:41 h |
| Rollout 2, active     |     garden | 30:00 | 33:37 | 34:50 |  46:07 |  56:33 | 1:25 h | 2:06 h | 3:02 h | 4:21 h |
| Rollout 2, active     |     bakery | 28:37 | 29:15 | 37:32 |  52:09 | 1:06 h | 1:37 h | 2:25 h | 3:29 h | 5:00 h |
| Rollout 2, active     |      dairy | 26:46 | 27:43 | 36:20 |  51:20 | 1:05 h | 1:39 h | 2:26 h | 3:32 h | 4:54 h |
| Rollout 2, automation |     tomato | 11:38 | 26:33 | 34:25 |  46:22 |  59:30 | 1:29 h | 2:09 h | 3:09 h | 4:15 h |
| Rollout 2, automation |        egg | 30:00 | 41:29 | 56:16 | 1:02 h | 1:27 h | 2:10 h | 3:16 h | 4:43 h | 6:42 h |
| Rollout 2, automation |       corn | 24:10 | 32:11 | 43:21 |  58:14 | 1:11 h | 1:50 h | 2:41 h | 3:58 h | 5:41 h |
| Rollout 2, automation |     coffee | 21:35 | 29:11 | 38:53 |  50:15 | 1:04 h | 1:42 h | 2:27 h | 3:28 h | 4:49 h |
| Rollout 2, automation |      berry | 24:17 | 31:40 | 39:46 |  51:17 | 1:06 h | 1:36 h | 2:23 h | 3:28 h | 4:50 h |
| Rollout 2, automation |     garden | 30:00 | 36:16 | 37:35 |  48:27 | 1:00 h | 1:30 h | 2:13 h | 3:11 h | 4:21 h |
| Rollout 2, automation |     bakery | 30:37 | 31:33 | 41:10 |  52:06 | 1:08 h | 1:40 h | 2:29 h | 3:38 h | 5:08 h |
| Rollout 2, automation |      dairy | 29:04 | 30:11 | 42:51 |  54:09 | 1:05 h | 1:44 h | 2:31 h | 3:40 h | 5:07 h |

## Active help: one frozen market, next five minutes, no purchases

| Frozen market         | Staff only: orders · income · walkouts | Player helps at till or stand | Gain | Player stays at checkout 1 | Gain | Active player (supply and help) | Gain |
| --------------------- | -------------------------------------: | ----------------------------: | ---: | -------------------------: | ---: | ------------------------------: | ---: |
| rollout 1, minute 20  |                       111 · $6,660 · 0 |              141 · $11.1K · 0 | 67 % |           122 · $10.3K · 0 | 55 % |                121 · $8,101 · 0 | 22 % |
| rollout 1, minute 60  |                      207 · $297.1K · 0 |             215 · $392.4K · 0 | 32 % |          216 · $403.9K · 0 | 36 % |               213 · $381.1K · 0 | 28 % |
| rollout 1, minute 240 |                      340 · $25.10M · 0 |             343 · $29.46M · 0 | 17 % |          338 · $35.60M · 0 | 42 % |               337 · $27.95M · 0 | 11 % |
| rollout 2, minute 20  |                       128 · $15.7K · 0 |              145 · $21.0K · 0 | 34 % |           136 · $23.9K · 0 | 52 % |                138 · $18.5K · 0 | 17 % |
| rollout 2, minute 60  |                       170 · $3.28M · 0 |              179 · $4.27M · 0 | 30 % |           179 · $4.61M · 0 | 41 % |                180 · $4.13M · 0 | 26 % |
| rollout 2, minute 240 |                     311 · $259.37M · 0 |            311 · $268.70M · 0 |  4 % |         309 · $350.09M · 0 | 35 % |              312 · $270.41M · 0 |  4 % |
| rollout 2, minute 480 |                       316 · $1.32B · 0 |              323 · $1.42B · 0 |  8 % |           319 · $1.85B · 0 | 40 % |                319 · $1.41B · 0 |  6 % |

## AP1 baseline (Premium brand, same layout, tests/sim/marketBot.ts)

| Minute |  Earned | Income/min (since last) | Orders | Purchases | Brand level |
| ------ | ------: | ----------------------: | -----: | --------: | ----------: |
| 5      |    $935 |                    $187 |     64 |        12 |           0 |
| 10     |  $3,053 |                    $424 |    150 |        14 |           0 |
| 20     |  $15.8K |                  $1,273 |    377 |        51 |           2 |
| 30     |  $1.54M |                 $152.9K |    703 |       135 |          14 |
| 60     | $17.69T |                $589.65B |   2090 |       118 |          49 |

## Money safety

| Run                   |      At |   Earned | Peak cash or vault | Top item price | Dearest next level |
| --------------------- | ------: | -------: | -----------------: | -------------: | -----------------: |
| Rollout 1, active     | 240 min | $440.44M |             $7.59M |         $69.1K |             $5.79M |
| Rollout 1, automation | 240 min | $292.13M |             $5.01M |         $66.0K |             $4.91M |
| Rollout 2, active     | 480 min |  $41.20B |           $262.02M |         $2.65M |           $201.31M |
| Rollout 2, automation | 480 min |  $38.47B |           $385.18M |         $2.65M |           $201.31M |

At the quality cap (500) the dearest item is $29.73M, a full six-item basket $178.36M (with tip $267.54M), and the last quality level $4.91B. The ledger limit is $9007.20T.
