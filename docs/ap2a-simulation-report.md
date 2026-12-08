# AP2 simulation report (production code)

> **Measured at `25498d9`, before the B1 correction** (docs/AP2A_DEPARTMENT_ECONOMY.md §8.3).
> Sales goals then read total earned minus the claimed AP2 goal rewards; since B1 they read the
> saved booked-sales counter. The market plays the same in the first two hours after B1, with
> identical checkpoints and goal times. Only the "booked sales reached" times in this report
> are slightly early, because rewards claimed since the last checkpoint counted as sales until
> the next one. Not regenerated: no full 8-hour campaign was run for B1.

Production engine, layout 7, `economy: "ap2"`, rollout 2 (8 departments, 15 stands), 50 ms steps.
No mocks: prices, service, purchases (x1) and goal rewards are the shipped code.
Windows are the last five minutes before each checkpoint (or since the previous one).

## Active, goal rewards claimed

| Minute |    Sales |  Rewards | Income/min | Tip share | Orders/min | Purchases (levels) | Gap median / max | Can invest | Till 1 / 2 busy | Sellers busy | Waiting at stands | Empty stand | Carts full | Player helping | Walkouts |
| ------ | -------: | -------: | ---------: | --------: | ---------: | -----------------: | ---------------: | ---------: | --------------: | -----------: | ----------------: | ----------: | ---------: | -------------: | -------: |
| 5      |     $886 |     $110 |       $200 |      20 % |       13.0 |            12 (12) |        20 / 63 s |       52 % |        63 % / – |         41 % |               0.6 |        11 % |       79 % |           36 % |        0 |
| 10     |   $3,606 |   $1,285 |       $779 |      19 % |       16.0 |            30 (30) |         4 / 43 s |       76 % |        73 % / – |         42 % |               0.2 |         4 % |       88 % |           38 % |        0 |
| 20     |   $38.1K |   $1,535 |     $5,245 |       1 % |       26.4 |            73 (73) |         3 / 22 s |       92 % |        71 % / – |         43 % |               1.3 |         9 % |       97 % |           10 % |        0 |
| 30     |  $382.9K |  $124.8K |     $69.2K |       0 % |       29.4 |          145 (145) |         0 / 16 s |       97 % |        75 % / – |         39 % |               1.2 |         4 % |       98 % |            1 % |        0 |
| 60     |  $19.57M |   $1.37M |     $1.45M |       0 % |       35.0 |            90 (90) |         2 / 19 s |      100 % |     41 % / 20 % |         44 % |               1.5 |         0 % |       95 % |            2 % |        0 |
| 120    | $289.27M |   $7.77M |     $8.74M |       0 % |       48.0 |            55 (55) |         4 / 21 s |      100 % |     37 % / 15 % |         37 % |               0.4 |         0 % |       95 % |            4 % |        0 |
| 240    |   $4.27B |  $40.27M |    $60.75M |       1 % |       63.4 |            28 (28) |        10 / 28 s |      100 % |      25 % / 6 % |         37 % |               1.1 |         0 % |       94 % |            8 % |        0 |
| 480    |  $47.58B | $165.27M |   $297.00M |       2 % |       65.2 |              8 (8) |        32 / 48 s |      100 % |      22 % / 7 % |         37 % |               1.3 |         0 % |       94 % |           15 % |        0 |

| Minute |                                                                                                                                           Departments: quality (stage) / sellers per stand / speed |                                                              Store | Level | Top price | Dearest next level | Cash / office vault |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | -----------------------------------------------------------------: | ----: | --------: | -----------------: | ------------------: |
| 5      |                                                                                                                                        tomato 5 (1) / 1 / 1, egg 1 (1) / 1 / 1, corn 1 (1) / 1 / 1 |           checkout 1, helpers 1, carts 0, marketing 0, expansion 0 |     4 |       $36 |               $600 |            $97 / $0 |
| 10     |                                                                                                                                       tomato 10 (2) / 1 / 1, egg 5 (1) / 1 / 1, corn 4 (1) / 1 / 1 |           checkout 3, helpers 1, carts 2, marketing 2, expansion 1 |     7 |       $84 |               $600 |           $104 / $0 |
| 20     |                                                                  tomato 25 (3) / 1 / 10, egg 6 (1) / 1 / 1, corn 11 (2) / 1 / 1, coffee 14 (2) / 1 / 1, berry 16 (2) / 1 / 1, garden 2 (1) / 1 / 1 |           checkout 5, helpers 3, carts 7, marketing 6, expansion 3 |    10 |      $348 |               $884 |       $600 / $1,856 |
| 30     |                   tomato 60 (4) / 1 / 10, egg 23 (2) / 1 / 1, corn 44 (3) / 1 / 1, coffee 39 (3) / 1 / 1, berry 45 (3) / 1 / 1, garden 27 (3) / 1 / 1, bakery 40 (3) / 1 / 1, dairy 42 (3) / 1 / 1 |          checkout 5, helpers 4, carts 7, marketing 10, expansion 4 |    15 |    $1,536 |             $5,526 |     $6,007 / $23.8K |
| 60     |            tomato 126 (6) / 1 / 10, egg 83 (5) / 1 / 1, corn 100 (6) / 1 / 1, coffee 112 (6) / 1 / 1, berry 116 (6) / 1 / 1, garden 123 (6) / 1 / 1, bakery 103 (6) / 1 / 1, dairy 108 (6) / 1 / 1 |   checkout 7 + 2nd, helpers 6, carts 11, marketing 12, expansion 4 |    26 |    $24.7K |            $174.6K |        $105.5K / $0 |
| 120    |          tomato 205 (8) / 4 / 28, egg 159 (7) / 2 / 12, corn 175 (7) / 1 / 1, coffee 188 (7) / 1 / 1, berry 192 (7) / 1 / 1, garden 201 (8) / 1 / 1, bakery 188 (7) / 1 / 1, dairy 180 (7) / 1 / 1 |  checkout 14 + 2nd, helpers 9, carts 19, marketing 19, expansion 4 |    42 |   $141.7K |             $1.84M |     $1.20M / $5.71M |
| 240    |        tomato 301 (10) / 4 / 28, egg 248 (8) / 2 / 12, corn 260 (9) / 1 / 1, coffee 284 (9) / 3 / 23, berry 282 (9) / 1 / 1, garden 299 (9) / 1 / 1, bakery 273 (9) / 1 / 1, dairy 274 (9) / 1 / 1 | checkout 29 + 2nd, helpers 15, carts 34, marketing 30, expansion 4 |    72 |   $510.6K |            $18.54M |   $12.91M / $31.04M |
| 480    | tomato 395 (11) / 4 / 28, egg 331 (10) / 2 / 12, corn 352 (11) / 1 / 1, coffee 371 (11) / 3 / 23, berry 371 (11) / 1 / 1, garden 387 (11) / 1 / 1, bakery 359 (11) / 1 / 1, dairy 358 (11) / 1 / 1 | checkout 30 + 2nd, helpers 20, carts 47, marketing 30, expansion 4 |   115 |    $2.68M |           $219.58M |   $41.34M / $58.51M |

## Active, no department goal rewards

| Minute |    Sales | Rewards | Income/min | Tip share | Orders/min | Purchases (levels) | Gap median / max | Can invest | Till 1 / 2 busy | Sellers busy | Waiting at stands | Empty stand | Carts full | Player helping | Walkouts |
| ------ | -------: | ------: | ---------: | --------: | ---------: | -----------------: | ---------------: | ---------: | --------------: | -----------: | ----------------: | ----------: | ---------: | -------------: | -------: |
| 5      |     $886 |    $110 |       $200 |      20 % |       13.0 |            12 (12) |        20 / 63 s |       52 % |        63 % / – |         41 % |               0.6 |        11 % |       79 % |           36 % |        0 |
| 10     |   $3,457 |    $210 |       $534 |      18 % |       15.4 |            21 (21) |        11 / 43 s |       59 % |        75 % / – |         40 % |               0.1 |         0 % |       89 % |           41 % |        0 |
| 20     |   $27.2K |    $535 |     $3,265 |       0 % |       23.4 |            54 (54) |         5 / 23 s |       65 % |        74 % / – |         39 % |               2.2 |        17 % |       96 % |            6 % |        0 |
| 30     |  $287.6K |    $810 |     $37.5K |       0 % |       30.0 |          146 (146) |         1 / 16 s |       96 % |        77 % / – |         34 % |               0.6 |         0 % |       97 % |            2 % |        0 |
| 60     |  $10.24M |    $810 |    $704.1K |       0 % |       33.2 |            77 (77) |         3 / 14 s |      100 % |     48 % / 22 % |         37 % |               0.5 |         0 % |       93 % |            2 % |        0 |
| 120    | $214.01M |    $810 |     $6.02M |       0 % |       43.8 |            51 (51) |         4 / 29 s |      100 % |     33 % / 16 % |         48 % |               1.0 |         0 % |       91 % |            1 % |        0 |
| 240    |   $3.46B |    $810 |    $52.42M |       0 % |       61.6 |            24 (24) |        11 / 28 s |      100 % |      25 % / 6 % |         36 % |               1.4 |         0 % |       92 % |            9 % |        0 |
| 480    |  $42.34B |    $810 |   $285.39M |       2 % |       64.6 |            10 (10) |        25 / 49 s |      100 % |      22 % / 5 % |         37 % |               1.5 |         0 % |       93 % |           29 % |        0 |

| Minute |                                                                                                                                           Departments: quality (stage) / sellers per stand / speed |                                                              Store | Level | Top price | Dearest next level | Cash / office vault |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | -----------------------------------------------------------------: | ----: | --------: | -----------------: | ------------------: |
| 5      |                                                                                                                                        tomato 5 (1) / 1 / 1, egg 1 (1) / 1 / 1, corn 1 (1) / 1 / 1 |           checkout 1, helpers 1, carts 0, marketing 0, expansion 0 |     4 |       $36 |               $600 |            $97 / $0 |
| 10     |                                                                                                                                       tomato 10 (2) / 1 / 1, egg 5 (1) / 1 / 1, corn 3 (1) / 1 / 1 |           checkout 3, helpers 1, carts 1, marketing 1, expansion 1 |     6 |       $84 |               $600 |            $69 / $0 |
| 20     |                                                                   tomato 23 (2) / 1 / 10, egg 5 (1) / 1 / 8, corn 6 (1) / 1 / 1, coffee 10 (2) / 1 / 1, berry 10 (2) / 1 / 1, garden 1 (1) / 1 / 1 |           checkout 5, helpers 3, carts 5, marketing 5, expansion 3 |    10 |      $162 |               $720 |       $1,038 / $874 |
| 30     |                   tomato 50 (4) / 2 / 10, egg 23 (2) / 1 / 8, corn 30 (3) / 1 / 1, coffee 36 (3) / 1 / 1, berry 36 (3) / 1 / 1, garden 19 (2) / 1 / 1, bakery 36 (3) / 1 / 1, dairy 27 (3) / 1 / 1 |          checkout 5, helpers 3, carts 7, marketing 10, expansion 4 |    14 |    $1,296 |             $4,221 |     $2,034 / $18.8K |
| 60     |                tomato 109 (6) / 2 / 10, egg 67 (4) / 1 / 8, corn 82 (5) / 1 / 1, coffee 100 (6) / 1 / 1, berry 97 (5) / 1 / 1, garden 100 (6) / 1 / 1, bakery 92 (5) / 1 / 1, dairy 97 (5) / 1 / 1 |    checkout 6 + 2nd, helpers 5, carts 9, marketing 11, expansion 4 |    23 |    $18.0K |            $128.3K |    $11.0K / $757.8K |
| 120    |           tomato 200 (8) / 2 / 10, egg 150 (7) / 1 / 8, corn 163 (7) / 1 / 1, coffee 176 (7) / 1 / 1, berry 183 (7) / 1 / 1, garden 194 (7) / 1 / 1, bakery 171 (7) / 1 / 1, dairy 169 (7) / 1 / 1 |  checkout 12 + 2nd, helpers 8, carts 17, marketing 17, expansion 4 |    38 |    $80.6K |             $1.13M |    $13.9K / $423.6K |
| 240    |         tomato 295 (9) / 2 / 10, egg 234 (8) / 3 / 18, corn 256 (9) / 1 / 1, coffee 272 (9) / 5 / 33, berry 276 (9) / 1 / 1, garden 291 (9) / 1 / 1, bakery 262 (9) / 1 / 1, dairy 267 (9) / 1 / 1 | checkout 26 + 2nd, helpers 14, carts 31, marketing 30, expansion 4 |    67 |   $490.3K |            $16.44M |    $8.07M / $12.10M |
| 480    | tomato 391 (11) / 2 / 10, egg 326 (10) / 3 / 18, corn 350 (11) / 1 / 1, coffee 362 (11) / 5 / 33, berry 364 (11) / 1 / 1, garden 383 (11) / 1 / 1, bakery 355 (11) / 1 / 1, dairy 359 (11) / 1 / 1 | checkout 30 + 2nd, helpers 20, carts 47, marketing 30, expansion 4 |   111 |    $2.65M |           $220.07M |  $128.35M / $11.82M |

## Automation, goal rewards claimed

| Minute |    Sales |  Rewards | Income/min | Tip share | Orders/min | Purchases (levels) | Gap median / max | Can invest | Till 1 / 2 busy | Sellers busy | Waiting at stands | Empty stand | Carts full | Player helping | Walkouts |
| ------ | -------: | -------: | ---------: | --------: | ---------: | -----------------: | ---------------: | ---------: | --------------: | -----------: | ----------------: | ----------: | ---------: | -------------: | -------: |
| 5      |     $801 |     $110 |       $183 |      17 % |       12.6 |            12 (12) |        17 / 70 s |       48 % |        70 % / – |         44 % |               0.6 |        10 % |       83 % |           23 % |        0 |
| 10     |   $2,211 |     $710 |       $402 |       0 % |       13.6 |            18 (18) |        13 / 67 s |       68 % |        86 % / – |         40 % |               0.3 |        10 % |       97 % |            0 % |        0 |
| 20     |   $19.6K |   $1,535 |     $2,311 |       0 % |       20.0 |            50 (50) |         5 / 25 s |       78 % |        65 % / – |         35 % |               3.0 |        22 % |       97 % |            0 % |        0 |
| 30     |  $196.5K |   $26.8K |     $34.0K |       0 % |       30.2 |          149 (149) |         0 / 11 s |       97 % |        79 % / – |         30 % |               0.3 |         2 % |       97 % |            6 % |        0 |
| 60     |  $15.14M |   $1.37M |     $1.19M |       0 % |       36.8 |            87 (87) |         2 / 18 s |      100 % |     48 % / 21 % |         35 % |               0.2 |         0 % |       94 % |            1 % |        0 |
| 120    | $266.24M |   $7.77M |     $7.70M |       0 % |       47.6 |            58 (58) |         5 / 17 s |      100 % |     33 % / 16 % |         47 % |               0.4 |         0 % |       92 % |            1 % |        0 |
| 240    |   $3.86B |  $40.27M |    $54.11M |       0 % |       63.6 |            26 (26) |        12 / 25 s |      100 % |      26 % / 7 % |         43 % |               1.0 |         0 % |       92 % |            4 % |        0 |
| 480    |  $43.70B | $165.27M |   $294.60M |       0 % |       64.4 |              7 (7) |        42 / 48 s |      100 % |      26 % / 6 % |         43 % |               1.5 |         0 % |       96 % |            8 % |        0 |

| Minute |                                                                                                                                          Departments: quality (stage) / sellers per stand / speed |                                                              Store | Level | Top price | Dearest next level | Cash / office vault |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | -----------------------------------------------------------------: | ----: | --------: | -----------------: | ------------------: |
| 5      |                                                                                                                                       tomato 4 (1) / 1 / 1, egg 3 (1) / 1 / 1, corn 1 (1) / 1 / 1 |           checkout 1, helpers 1, carts 0, marketing 0, expansion 0 |     4 |       $36 |               $600 |            $23 / $0 |
| 10     |                                                                                                                                       tomato 8 (1) / 1 / 1, egg 6 (1) / 1 / 1, corn 4 (1) / 1 / 1 |           checkout 2, helpers 1, carts 1, marketing 1, expansion 1 |     6 |       $37 |               $600 |           $309 / $0 |
| 20     |                                                                    tomato 19 (2) / 1 / 10, egg 6 (1) / 1 / 7, corn 6 (1) / 1 / 5, coffee 8 (1) / 1 / 4, berry 4 (1) / 1 / 1, garden 1 (1) / 1 / 1 |           checkout 5, helpers 2, carts 5, marketing 4, expansion 3 |     9 |      $138 |               $720 |         $556 / $296 |
| 30     |                   tomato 45 (3) / 2 / 12, egg 18 (2) / 2 / 8, corn 33 (3) / 1 / 5, coffee 36 (3) / 1 / 4, berry 33 (3) / 1 / 1, garden 7 (1) / 1 / 1, bakery 14 (2) / 1 / 1, dairy 25 (3) / 1 / 1 |          checkout 5, helpers 3, carts 7, marketing 10, expansion 4 |    14 |      $829 |             $3,264 |     $3,788 / $14.6K |
| 60     |            tomato 116 (6) / 2 / 12, egg 88 (5) / 2 / 8, corn 92 (5) / 1 / 5, coffee 101 (6) / 1 / 4, berry 109 (6) / 1 / 1, garden 119 (6) / 1 / 1, bakery 101 (6) / 1 / 1, dairy 100 (6) / 1 / 1 |   checkout 7 + 2nd, helpers 6, carts 10, marketing 12, expansion 4 |    25 |    $24.2K |            $149.7K |     $1,014 / $1.28M |
| 120    |          tomato 201 (8) / 2 / 12, egg 157 (7) / 2 / 8, corn 168 (7) / 1 / 5, coffee 180 (7) / 1 / 4, berry 187 (7) / 1 / 1, garden 200 (8) / 1 / 1, bakery 177 (7) / 1 / 1, dairy 181 (7) / 1 / 1 |  checkout 14 + 2nd, helpers 9, carts 19, marketing 19, expansion 4 |    42 |   $141.0K |             $1.82M |    $93.4K / $20.98M |
| 240    |         tomato 297 (9) / 2 / 12, egg 236 (8) / 2 / 8, corn 259 (9) / 1 / 5, coffee 274 (9) / 4 / 25, berry 278 (9) / 1 / 1, garden 294 (9) / 1 / 1, bakery 266 (9) / 1 / 1, dairy 266 (9) / 1 / 1 | checkout 29 + 2nd, helpers 15, carts 34, marketing 30, expansion 4 |    72 |   $497.7K |            $16.22M |  $879.2K / $265.62M |
| 480    | tomato 392 (11) / 2 / 12, egg 326 (10) / 2 / 8, corn 350 (11) / 1 / 5, coffee 365 (11) / 4 / 25, berry 368 (11) / 1 / 1, garden 385 (11) / 1 / 1, bakery 358 (11) / 1 / 1, dairy 354 (11) / 1 / 1 | checkout 30 + 2nd, helpers 20, carts 47, marketing 30, expansion 4 |   114 |    $2.67M |           $206.51M | $184.78M / $162.52M |

## Goal rewards (D11): with and without claiming the department goals

| Goal                   | Reached (no department rewards) | Income/min then |   Reward | Reward ÷ income/min | Reached (rewards claimed) |   Earlier by | Reward ÷ income/min when claimed |
| ---------------------- | ------------------------------: | --------------: | -------: | ------------------: | ------------------------: | -----------: | -------------------------------: |
| orders-100             |                            7:10 |            $471 |     $500 |             1.1 min |                      7:10 |   0 % (0:00) |                          1.1 min |
| ap2-quality-10         |                            9:28 |            $442 |     $500 |             1.1 min |                      9:47 | -3 % (−0:19) |                          0.6 min |
| full-market            |                           24:58 |          $25.0K |   $25.0K |             1.0 min |                     22:24 |  10 % (2:34) |                          1.8 min |
| ap2-quality-50         |                           28:26 |          $32.6K |   $33.0K |             1.0 min |                     27:27 |   3 % (0:59) |                          0.7 min |
| made-here              |                           31:58 |          $66.6K |   $65.0K |             1.0 min |                     28:06 |  12 % (3:52) |                          1.4 min |
| ap2-every-stage-3      |                           34:18 |          $67.3K |   $70.0K |             1.0 min |                     30:00 |  13 % (4:18) |                          1.2 min |
| ap2-earned-1000000     |                           38:12 |         $124.2K |  $125.0K |             1.0 min |                     34:59 |   8 % (3:13) |                          0.9 min |
| ap2-orders-1000        |                           42:03 |         $187.4K |  $190.0K |             1.0 min |                     41:09 |   2 % (0:54) |                          0.7 min |
| ap2-two-lanes          |                           48:36 |         $330.7K |  $330.0K |             1.0 min |                     41:09 |  15 % (7:27) |                          1.1 min |
| ap2-full-team          |                               – |               – |  $200.0K |                   – |                         – |            – |                                – |
| ap2-quality-100        |                           54:37 |         $532.7K |  $530.0K |             1.0 min |                     46:08 |  16 % (8:29) |                          1.0 min |
| ap2-every-stage-6      |                          1:20 h |          $1.88M |   $1.90M |             1.0 min |                    1:12 h |  10 % (8:00) |                          1.0 min |
| ap2-earned-100000000   |                          1:39 h |          $4.51M |   $4.50M |             1.0 min |                    1:31 h |   8 % (8:02) |                          0.8 min |
| ap2-orders-5000        |                          2:22 h |         $12.46M |  $12.50M |             1.0 min |                    2:17 h |   3 % (4:44) |                          0.9 min |
| ap2-quality-250        |                          2:56 h |         $20.39M |  $20.00M |             1.0 min |                    2:42 h |  8 % (13:37) |                          1.0 min |
| ap2-earned-10000000000 |                          5:15 h |        $126.37M | $125.00M |             1.0 min |                    5:00 h |  5 % (14:51) |                          1.1 min |
| ap2-quality-500        |                               – |               – | $300.00M |                   – |                         – |            – |                                – |

| Booked sales reached | Rewards claimed | No department rewards | Time saved |
| -------------------- | --------------: | --------------------: | ---------: |
| $10.0K               |           13:48 |                 14:21 |        4 % |
| $100.0K              |           22:48 |                 24:57 |        9 % |
| $1.00M               |           34:36 |                 38:12 |        9 % |
| $10.00M              |           51:41 |                 59:40 |       13 % |
| $100.00M             |          1:31 h |                1:39 h |        8 % |
| $1.00B               |          2:43 h |                2:56 h |        7 % |
| $10.00B              |          5:00 h |                5:15 h |        5 % |

| Minute | Sales, rewards claimed | Sales, no department rewards | Ratio | Rewards ÷ sales |
| ------ | ---------------------: | ---------------------------: | ----: | --------------: |
| 5      |                   $886 |                         $886 |  1.00 |            12 % |
| 10     |                 $3,606 |                       $3,457 |  1.04 |            36 % |
| 20     |                 $38.1K |                       $27.2K |  1.40 |             4 % |
| 30     |                $382.9K |                      $287.6K |  1.33 |            33 % |
| 60     |                $19.57M |                      $10.24M |  1.91 |             7 % |
| 120    |               $289.27M |                     $214.01M |  1.35 |             3 % |
| 240    |                 $4.27B |                       $3.46B |  1.24 |             1 % |
| 480    |                $47.58B |                      $42.34B |  1.12 |             0 % |

## Stage reached (first time)

| Run                                | Department |   q10 |   q25 |   q50 |    q75 |   q100 |   q150 |   q200 |   q250 |   q300 |
| ---------------------------------- | ---------: | ----: | ----: | ----: | -----: | -----: | -----: | -----: | -----: | -----: |
| Active, goal rewards claimed       |     tomato |  9:47 | 19:36 | 27:27 |  38:37 |  46:08 | 1:12 h | 1:52 h | 2:42 h | 3:51 h |
| Active, goal rewards claimed       |        egg | 20:12 | 30:00 | 42:01 |  52:49 | 1:12 h | 1:51 h | 2:55 h | 4:00 h | 6:12 h |
| Active, goal rewards claimed       |       corn | 19:51 | 22:26 | 34:59 |  44:05 |  59:31 | 1:32 h | 2:22 h | 3:28 h | 5:12 h |
| Active, goal rewards claimed       |     coffee | 17:00 | 25:05 | 30:02 |  42:01 |  50:21 | 1:23 h | 2:07 h | 3:03 h | 4:25 h |
| Active, goal rewards claimed       |      berry | 18:29 | 22:25 | 31:21 |  40:43 |  49:45 | 1:25 h | 2:04 h | 3:03 h | 4:22 h |
| Active, goal rewards claimed       |     garden | 28:07 | 29:46 | 31:54 |  37:56 |  49:15 | 1:17 h | 1:54 h | 2:49 h | 4:00 h |
| Active, goal rewards claimed       |     bakery | 22:37 | 26:18 | 33:17 |  41:10 |  53:18 | 1:26 h | 2:14 h | 3:14 h | 4:38 h |
| Active, goal rewards claimed       |      dairy | 24:01 | 26:23 | 32:34 |  43:25 |  54:56 | 1:25 h | 2:14 h | 3:14 h | 4:43 h |
| Active, no department goal rewards |     tomato |  9:28 | 20:57 | 28:26 |  40:19 |  54:37 | 1:21 h | 1:59 h | 2:56 h | 4:05 h |
| Active, no department goal rewards |        egg | 20:09 | 30:03 | 47:22 | 1:00 h | 1:20 h | 1:59 h | 3:07 h | 4:25 h | 6:19 h |
| Active, no department goal rewards |       corn | 20:37 | 23:54 | 41:18 |  54:43 | 1:08 h | 1:41 h | 2:32 h | 3:42 h | 5:14 h |
| Active, no department goal rewards |     coffee | 17:48 | 25:32 | 33:25 |  47:48 |  59:23 | 1:34 h | 2:17 h | 3:20 h | 4:44 h |
| Active, no department goal rewards |      berry | 19:26 | 23:16 | 36:09 |  45:43 | 1:01 h | 1:31 h | 2:15 h | 3:15 h | 4:37 h |
| Active, no department goal rewards |     garden | 28:02 | 34:18 | 35:30 |  42:45 |  58:43 | 1:25 h | 2:00 h | 3:00 h | 4:09 h |
| Active, no department goal rewards |     bakery | 26:25 | 29:20 | 38:41 |  49:52 | 1:04 h | 1:35 h | 2:22 h | 3:25 h | 4:55 h |
| Active, no department goal rewards |      dairy | 27:06 | 27:42 | 38:09 |  48:48 | 1:00 h | 1:36 h | 2:24 h | 3:26 h | 4:54 h |
| Automation, goal rewards claimed   |     tomato | 10:21 | 25:46 | 31:44 |  40:57 |  49:03 | 1:14 h | 1:58 h | 2:47 h | 4:02 h |
| Automation, goal rewards claimed   |        egg | 25:33 | 37:04 | 44:42 |  56:01 | 1:14 h | 1:53 h | 2:59 h | 4:17 h | 6:32 h |
| Automation, goal rewards claimed   |       corn | 21:54 | 25:22 | 41:05 |  50:04 | 1:01 h | 1:35 h | 2:22 h | 3:43 h | 5:14 h |
| Automation, goal rewards claimed   |     coffee | 22:24 | 27:17 | 36:05 |  43:19 |  56:37 | 1:26 h | 2:12 h | 3:09 h | 4:33 h |
| Automation, goal rewards claimed   |      berry | 21:59 | 26:49 | 36:48 |  43:25 |  54:27 | 1:28 h | 2:07 h | 3:10 h | 4:35 h |
| Automation, goal rewards claimed   |     garden | 30:00 | 32:48 | 35:24 |  40:43 |  51:41 | 1:18 h | 1:56 h | 2:51 h | 4:11 h |
| Automation, goal rewards claimed   |     bakery | 29:28 | 30:29 | 32:26 |  43:56 |  58:47 | 1:31 h | 2:19 h | 3:23 h | 4:53 h |
| Automation, goal rewards claimed   |      dairy | 28:32 | 29:10 | 37:05 |  46:21 |  57:29 | 1:31 h | 2:16 h | 3:20 h | 4:52 h |

## Active work: one frozen market, next five minutes, no purchases

| Frozen market (automation run) | Staff only: orders · basket + tips · walkouts | Player helps at till or stand | Throughput gain | Revenue gain |   Player stays at checkout 1 | Throughput gain | Revenue gain | Active player (supply and help) | Throughput gain | Revenue gain |
| ------------------------------ | --------------------------------------------: | ----------------------------: | --------------: | -----------: | ---------------------------: | --------------: | -----------: | ------------------------------: | --------------: | -----------: |
| minute 20                      |                          99 · $14.4K + $0 · 0 |       112 · $16.0K + $626 · 0 |            12 % |         16 % |     99 · $14.5K + $6,536 · 0 |             1 % |         46 % |         132 · $19.4K + $308 · 0 |            35 % |         37 % |
| minute 60                      |                         184 · $7.23M + $0 · 0 |     188 · $7.40M + $1.17M · 0 |             2 % |         19 % |    187 · $7.40M + $2.25M · 0 |             2 % |         33 % |       189 · $7.43M + $1.33M · 0 |             3 % |         21 % |
| minute 240                     |                       320 · $271.75M + $0 · 0 |   334 · $284.14M + $8.07M · 0 |             5 % |          8 % | 324 · $276.36M + $99.70M · 0 |             2 % |         38 % |     325 · $275.47M + $4.41M · 0 |             1 % |          3 % |
| minute 480                     |                         314 · $1.43B + $0 · 0 |    318 · $1.45B + $35.75M · 0 |             2 % |          4 % |  316 · $1.45B + $518.54M · 0 |             1 % |         38 % |      316 · $1.46B + $69.06M · 0 |             2 % |          7 % |

Throughput gain compares basket value (orders × prices, no tips); revenue gain adds the personal-service tip.

## AP1 baseline (Premium brand, same layout, tests/sim/marketBot.ts)

| Minute |  Earned | Income/min (since last) | Orders | Purchases | Brand level |
| ------ | ------: | ----------------------: | -----: | --------: | ----------: |
| 5      |    $935 |                    $187 |     64 |        12 |           0 |
| 10     |  $3,053 |                    $424 |    150 |        14 |           0 |
| 20     |  $15.8K |                  $1,273 |    377 |        51 |           2 |
| 30     |  $1.54M |                 $152.9K |    703 |       135 |          14 |
| 60     | $17.69T |                $589.65B |   2090 |       118 |          49 |

## Money safety

| Run                                |      At |  Earned | Peak cash or vault | Top item price | Dearest next level |
| ---------------------------------- | ------: | ------: | -----------------: | -------------: | -----------------: |
| Active, goal rewards claimed       | 480 min | $47.74B |           $277.81M |         $2.68M |           $219.58M |
| Active, no department goal rewards | 480 min | $42.34B |           $254.91M |         $2.65M |           $220.07M |
| Automation, goal rewards claimed   | 480 min | $43.86B |           $767.92M |         $2.67M |           $206.51M |

At the quality cap (500) the dearest item is $29.73M, a full six-item basket $178.36M (with tip $267.54M), and the last quality level $4.91B. The ledger limit is $9007.20T.
